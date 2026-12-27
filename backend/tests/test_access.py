"""Checks login, roles and the enrolment rule. Run with: python -m pytest"""
import os
import tempfile

os.environ.setdefault("SECRET_KEY", "test-only-key-that-is-long-enough-123456")
# Never touch the real database, even if .env points at it.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", f"sqlite:///{tempfile.mkdtemp()}/test.db"
)

import pytest
from fastapi.testclient import TestClient

from app.database import Base, engine
from app.main import app
from app.seed import DEMO_PASSWORD, seed


@pytest.fixture
def client():
    Base.metadata.drop_all(engine)
    seed()
    with TestClient(app) as c:
        yield c


def login(client, name):
    res = client.post("/api/auth/login", json={"email": f"{name}@demo.com", "password": DEMO_PASSWORD})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}"}


def course_id(client, code):
    courses = client.get("/api/courses", headers=login(client, "admin")).json()
    return next(c["id"] for c in courses if c["code"] == code)


def add(client, who, cid, files=None, **form):
    return client.post(f"/api/courses/{cid}/materials", headers=login(client, who),
                       data={"title": "New item", **form}, files=files)


def test_login_rejects_bad_details_and_missing_token(client):
    bad = client.post("/api/auth/login", json={"email": "admin@demo.com", "password": "wrong"})
    assert bad.status_code == 401
    assert client.get("/api/courses").status_code == 401
    assert client.get("/api/courses", headers={"Authorization": "Bearer rubbish"}).status_code == 401


def test_register_always_creates_a_student(client):
    data = {"full_name": "New Learner", "email": "Learner@Demo.com", "password": "Secret@123", "role": "admin"}
    made = client.post("/api/auth/register", json=data)
    assert made.status_code == 201 and made.json()["user"]["role"] == "student"
    h = {"Authorization": f"Bearer {made.json()['token']}"}
    assert client.get("/api/users", headers=h).status_code == 403
    assert client.get("/api/courses", headers=h).json() == []  # nothing until the admin enrolls them
    assert client.post("/api/auth/register", json=data).status_code == 409
    assert client.post("/api/auth/register", json={**data, "email": "x@demo.com", "password": "short"}).status_code == 422

    py, admin = course_id(client, "PY101"), login(client, "admin")
    client.post(f"/api/courses/{py}/students", headers=admin, json={"student_ids": [made.json()["user"]["id"]]})
    assert [c["code"] for c in client.get("/api/courses", headers=h).json()] == ["PY101"]


def test_password_hash_is_never_sent(client):
    assert "hash" not in client.get("/api/users", headers=login(client, "admin")).text


def test_student_sees_only_enrolled_courses(client):
    arjun = login(client, "student")
    codes = {c["code"] for c in client.get("/api/courses", headers=arjun).json()}
    assert codes == {"PY101", "DB201", "DS102", "WD202"}
    ml = course_id(client, "ML301")
    for path in ("", "/materials", "/topics"):
        assert client.get(f"/api/courses/{ml}{path}", headers=arjun).status_code == 404


def test_student_cannot_reach_material_through_another_course(client):
    ml, py = course_id(client, "ML301"), course_id(client, "PY101")
    secret = client.get(f"/api/courses/{ml}/materials", headers=login(client, "leela")).json()[0]["id"]
    res = client.get(f"/api/courses/{py}/materials/{secret}", headers=login(client, "student"))
    assert res.status_code == 404


def test_student_pages_cover_only_enrolled_courses(client):
    arjun, admin = login(client, "student"), login(client, "admin")
    mine = {"PY101", "DB201", "DS102", "WD202"}
    materials = client.get("/api/my/materials", headers=arjun).json()
    tests = client.get("/api/my/tests", headers=arjun).json()
    assert {m["course"]["code"] for m in materials} == mine
    assert {t["course_code"] for t in tests} <= mine and tests
    assert all("percent" in t if t["state"] == "released" else "percent" not in t for t in tests)
    for path in ("materials", "tests"):
        assert client.get(f"/api/my/{path}", headers=admin).status_code == 403

    # Removing him from a course removes it from both pages at once.
    py = course_id(client, "PY101")
    me = client.get("/api/auth/me", headers=arjun).json()["id"]
    client.delete(f"/api/courses/{py}/students/{me}", headers=admin)
    assert "PY101" not in {m["course"]["code"] for m in client.get("/api/my/materials", headers=arjun).json()}
    assert "PY101" not in {t["course_code"] for t in client.get("/api/my/tests", headers=arjun).json()}


def test_adding_demo_data_again_changes_nothing(client):
    py, admin, arjun = course_id(client, "PY101"), login(client, "admin"), login(client, "student")
    me = client.get("/api/auth/me", headers=arjun).json()["id"]
    client.delete(f"/api/courses/{py}/students/{me}", headers=admin)
    before = [client.get(p, headers=admin).json() for p in ("/api/users", "/api/courses", "/api/reports/results")]
    seed()
    after = [client.get(p, headers=admin).json() for p in ("/api/users", "/api/courses", "/api/reports/results")]
    assert after == before  # the removed enrolment was not put back either


def test_removing_a_student_removes_access(client):
    py, admin, arjun = course_id(client, "PY101"), login(client, "admin"), login(client, "student")
    me = client.get("/api/auth/me", headers=arjun).json()["id"]
    assert client.delete(f"/api/courses/{py}/students/{me}", headers=admin).status_code == 204
    assert client.get(f"/api/courses/{py}", headers=arjun).status_code == 404
    # Enrolling twice is harmless.
    for _ in range(2):
        res = client.post(f"/api/courses/{py}/students", headers=admin, json={"student_ids": [me]})
        assert res.status_code == 204
    assert client.get(f"/api/courses/{py}", headers=arjun).status_code == 200


def test_only_admin_manages_people_and_courses(client):
    py = course_id(client, "PY101")
    course = {"code": "X1", "title": "Something"}
    for who in ("student", "instructor"):
        h = login(client, who)
        assert client.get("/api/users", headers=h).status_code == 403
        assert client.post("/api/courses", headers=h, json=course).status_code == 403
        assert client.delete(f"/api/courses/{py}", headers=h).status_code == 403
    assert client.get(f"/api/courses/{py}/students", headers=login(client, "student")).status_code == 403


def test_instructor_only_works_on_own_courses(client):
    py = course_id(client, "PY101")
    assert add(client, "instructor", py, kind="text", content_text="Notes").status_code == 201
    assert add(client, "leela", py, kind="text", content_text="Notes").status_code == 404
    assert add(client, "student", py, kind="text", content_text="Notes").status_code == 403


def test_admin_user_rules(client):
    h = login(client, "admin")
    new = {"full_name": "Test Person", "email": "New@Demo.com", "password": "Secret@123", "role": "student"}
    created = client.post("/api/users", headers=h, json=new)
    assert created.status_code == 201 and created.json()["email"] == "new@demo.com"
    assert client.post("/api/users", headers=h, json=new).status_code == 409

    theirs = client.post("/api/auth/login", json={"email": "new@demo.com", "password": "Secret@123"}).json()
    token = {"Authorization": f"Bearer {theirs['token']}"}
    url = f"/api/users/{created.json()['id']}"
    assert client.patch(url, headers=h, json={"is_active": False}).status_code == 200
    assert client.get("/api/auth/me", headers=token).status_code == 401  # old token stops working

    me = client.get("/api/auth/me", headers=h).json()["id"]
    assert client.patch(f"/api/users/{me}", headers=h, json={"is_active": False}).status_code == 400


def test_course_create_edit_delete(client):
    h = login(client, "admin")
    made = client.post("/api/courses", headers=h, json={"code": "web1", "title": "Web Basics"})
    assert made.status_code == 201 and made.json()["code"] == "WEB1"
    assert client.post("/api/courses", headers=h, json={"code": "WEB1", "title": "Again"}).status_code == 409
    student = client.get("/api/users?role=student", headers=h).json()[0]["id"]
    bad = client.put(f"/api/courses/{made.json()['id']}", headers=h,
                     json={"code": "WEB1", "title": "Web", "instructor_id": student})
    assert bad.status_code == 400
    assert client.delete(f"/api/courses/{course_id(client, 'PY101')}", headers=h).status_code == 409  # has results
    assert client.delete(f"/api/courses/{made.json()['id']}", headers=h).status_code == 204


def test_material_validation_and_download(client):
    py = course_id(client, "PY101")
    assert add(client, "instructor", py, kind="link", url="javascript:alert(1)").status_code == 400
    assert add(client, "instructor", py, kind="file", files={"file": ("a.exe", b"x")}).status_code == 400
    assert add(client, "instructor", py, kind="file", files={"file": ("a.pdf", b"not a pdf")}).status_code == 400
    big = b"x" * (5 * 1024 * 1024 + 1)
    assert add(client, "instructor", py, kind="file", files={"file": ("a.txt", big)}).status_code == 413

    made = add(client, "instructor", py, kind="file", files={"file": ("my notes.txt", b"Loops repeat")})
    assert made.status_code == 201
    url = f"/api/courses/{py}/materials/{made.json()['id']}"
    student = login(client, "student")
    assert client.get(url, headers=student).json()["content_text"] == "Loops repeat"
    assert client.get(url + "/download", headers=student).content == b"Loops repeat"
    assert client.delete(url, headers=student).status_code == 403
    assert client.delete(url, headers=login(client, "instructor")).status_code == 204


def test_topics_are_unique_and_searchable_materials(client):
    py, h = course_id(client, "PY101"), login(client, "instructor")
    url = f"/api/courses/{py}/topics"
    assert client.post(url, headers=h, json={"name": "loops"}).status_code == 409
    topic = client.post(url, headers=h, json={"name": "Classes"})
    assert topic.status_code == 201
    assert client.delete(f"{url}/{topic.json()['id']}", headers=h).status_code == 204
    found = client.get(f"/api/courses/{py}/materials?search=WRITING", headers=h).json()
    assert [m["title"] for m in found] == ["Writing functions"]
