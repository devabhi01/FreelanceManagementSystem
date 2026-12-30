import json
import os
import secrets
from datetime import date, timedelta
from pathlib import Path
from threading import Lock
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.security import HTTPBasic
from fastapi.staticfiles import StaticFiles
from pymongo import MongoClient
from pymongo.errors import PyMongoError

load_dotenv()
uri = os.getenv("MONGODB_URI")
password = os.getenv("OWNER_PASSWORD", "")
if uri and len(password) < 12:
    raise RuntimeError("Set OWNER_PASSWORD to at least 12 characters")
if os.getenv("AWS_LAMBDA_FUNCTION_NAME") and (not uri or not password.isascii() or not password.isprintable()):
    raise RuntimeError("Lambda requires Atlas and a printable ASCII owner password")
security = HTTPBasic(auto_error=False)


def owner(request: Request, auth=Depends(security)):
    if password and (not auth or auth.username != "owner" or not secrets.compare_digest(
        auth.password.encode(), password.encode()
    )):
        raise HTTPException(401, "Sign in", headers={"WWW-Authenticate": "Basic"})
    if request.method != "GET" and request.headers.get("x-workspace") != "forma":
        raise HTTPException(403, "Missing workspace header")


app = FastAPI(dependencies=[Depends(owner)])
app.mount("/static", StaticFiles(directory="static"))
fields = {
    "clients": dict(name="Company or client", contact="Contact", email="Email", phone="Phone",
                    status=["Active", "Lead", "Inactive"], address="Billing address"),
    "projects": dict(name="Project", client="@clients", budget="$", due="date",
                     status=["In progress", "Planned", "On hold", "Completed"]),
    "tasks": dict(name="Task", project="@projects", due="date", priority=["Medium", "High", "Low"],
                  status=["To do", "In progress", "Done"]),
    "invoices": dict(name="Invoice number", client="@clients", amount="$", issued="date",
                     due="date", status=["Draft", "Sent", "Paid"], paid="date"),
    "time": dict(name="Work description", project="@projects", day="date", hours="$", rate="$",
                 status=["Unbilled", "Billed"]),
    "expenses": dict(name="Expense", category="Category", amount="$", day="date"),
}
for schema in fields.values():
    schema["notes"] = "Notes"

lock = Lock()
file = Path("demo.json")
empty = {"_id": "owner", "version": 0, **{key: [] for key in fields}}
if uri:
    collection = MongoClient(uri, serverSelectionTimeoutMS=6000).forma.workspaces


def sample():
    today = date.today()
    def day(n):
        return str(today + timedelta(days=n))
    data = {**empty, **{key: [] for key in fields}}
    def add(key, *values):
        row = dict.fromkeys(fields[key], "")
        row.update(zip(fields[key], values))
        row["id"] = uuid4().hex
        data[key].append(row)
        return row["id"]
    clients = []
    for i, name in enumerate(["Linear Studio", "Orbit Labs", "Northwind", "Acme Design", "Vertex", "Layers"]):
        c = add("clients", name, ["Alex Kim", "Maya Chen", "Sam Bell", "Nora Fox", "Kai Lee", "Jo Ray"][i],
                f"hello{i}@example.com", "", "Active")
        clients.append(c)
        p = add("projects", ["Website redesign", "Mobile app UI", "Brand identity", "Design system", "Landing page", "UX research"][i],
                c, 3500+i*500, day(i*3+6), "In progress" if i < 4 else "Planned")
        add("tasks", ["Send homepage concepts", "Review wireframes", "Finalize logo variations", "Update component library", "Prepare proposal", "Schedule kickoff"][i],
            p, day(i), ["High", "Medium", "Low"][i%3], "To do")
    for i, amount in enumerate([2100, 3800, 2900, 5100, 4200, 6850]):
        d = (today.replace(day=1) - timedelta(days=1))
        for _ in range(4-i):
            d = d.replace(day=1) - timedelta(days=1)
        d = str(today if i == 5 else d)
        add("invoices", f"INV-{101+i}", clients[i], amount, d, d, "Paid", d)
    for i, amount in enumerate([1250, 3200, 1800]):
        add("invoices", f"INV-{107+i}", clients[i], amount, day(-12), day(i*6-2), "Sent")
    return data


def read():
    if uri:
        data = collection.find_one({"_id": "owner"})
        if data is None:
            collection.update_one({"_id": "owner"}, {"$setOnInsert": empty}, upsert=True)
            data = collection.find_one({"_id": "owner"})
        return data
    if not file.exists():
        file.write_text(json.dumps(sample()))
    return json.loads(file.read_text())


@app.get("/")
def home():
    return FileResponse("static/index.html")


@app.get("/api")
def workspace():
    with lock:
        return dict(data=read(), fields=fields, demo=not uri,
                    business=os.getenv("BUSINESS_NAME", "My Studio"), currency=os.getenv("CURRENCY", "USD"))


def validate(data, key, row, uid):
    for field, kind in fields[key].items():
        v = row[field]
        if not isinstance(v, str) or len(v) > 5000:
            raise ValueError(field)
        v = row[field] = v.strip()
        if field in ("notes", "address", "contact", "phone", "email"):
            continue
        if field == "paid" and row["status"] != "Paid":
            row[field] = ""
            continue
        if not v or (isinstance(kind, list) and v not in kind):
            raise ValueError(field)
        if kind == "date":
            row[field] = date.fromisoformat(v).isoformat()
        elif kind == "$":
            n = float(v)
            if not 0 <= n <= 1e10 or round(n, 2) != n or (field in ("hours","amount") and not n):
                raise ValueError(field)
            row[field] = n
        elif isinstance(kind, str) and kind.startswith("@"):
            if not any(r["id"] == v for r in data[kind[1:]]):
                raise ValueError(field)
    if key == "invoices":
        if any(r["id"] != uid and r["name"].lower() == row["name"].lower() for r in data[key]):
            raise HTTPException(409, "Invoice number already exists")
        if row["due"] < row["issued"] or (row["paid"] and row["paid"] < row["issued"]):
            raise ValueError("invoice dates")


@app.post("/api/{key}")
def change(key: str, body: dict):
    if key not in fields:
        raise HTTPException(404)
    with lock:
        data = read()
        version = data["version"]
        if body.get("version") != version:
            raise HTTPException(409, "Workspace changed. Refresh before editing.")
        uid = body.get("id")
        items = data[key]
        old = next((r for r in items if r["id"] == uid), None)
        if uid and not old:
            raise HTTPException(404, "Record missing")
        if body.get("delete") and old:
            if any(uid in (r.get("client"), r.get("project")) for k in fields for r in data[k]):
                raise HTTPException(409, "Remove or reassign linked records first.")
            items.remove(old)
        else:
            row = {f: body.get(f, "") for f in fields[key]}
            try:
                validate(data, key, row, uid)
            except ValueError as e:
                raise HTTPException(422, f"Check required fields and values ({str(e)[:60]})")
            if old:
                old.update(row)
            else:
                items.append(dict(row, id=uuid4().hex))
        data["version"] += 1
        if uri:
            try:
                if not collection.replace_one({"_id": "owner", "version": version}, data).matched_count:
                    raise HTTPException(409, "Refresh and retry")
            except PyMongoError:
                raise HTTPException(503, "Atlas write failed. Refresh to verify changes.")
        else:
            tmp = file.with_suffix(".json.tmp")
            tmp.write_text(json.dumps(data))
            tmp.replace(file)
        return data
