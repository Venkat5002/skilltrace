"""Checks each business rule in section 4 of the assignment."""
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import httpx
import pytest
from sqlalchemy import select, update

from test_access import client, course_id, login  # noqa: F401  (client is a fixture)

from app import ai
from app.analytics import average_score
from app.config import settings
from app.database import SessionLocal, is_sqlite
from app.models import Attempt, Question, utcnow
from app.schemas import QuestionBody


def course_tests(client, who, code):
    cid = course_id(client, code)
    return {t["title"]: t for t in client.get(f"/api/courses/{cid}/assessments", headers=login(client, who)).json()}


def start(client, who="student", code="PY101", title="Python Practice Quiz"):
    h = login(client, who)
    test = course_tests(client, who, code)[title]
    res = client.post(f"/api/assessments/{test['id']}/start", headers=h)
    assert res.status_code == 200, res.text
    return h, test["id"], f"/api/attempts/{res.json()['attempt_id']}"


def right_answers(paper):
    with SessionLocal() as db:
        key = dict(db.execute(select(Question.id, Question.correct_index)).all())
    return [{"question_id": q["id"], "selected_index": key[q["id"]]} for q in paper["questions"]]


def expire(url):
    with SessionLocal() as db:
        db.execute(update(Attempt).where(Attempt.id == int(url.split("/")[-1]))
                   .values(expires_at=utcnow() - timedelta(minutes=1)))
        db.commit()


def fake_ai(monkeypatch, reply, status=200):
    calls = []

    def post(url, **kwargs):
        calls.append((url, kwargs))
        body = {"candidates": [{"content": {"parts": [{"text": reply}]}}]}
        return httpx.Response(status, json=body, request=httpx.Request("POST", url))
    monkeypatch.setattr(ai.httpx, "post", post)
    monkeypatch.setattr(settings, "gemini_api_key", "fake-key")
    return calls


GOOD = {"text": "What does len('abc') return?", "options": ["3", "2", "4", "abc"], "correct_index": 0, "explanation": "Three letters."}


# ---------------------------------------------------------------- timer and submission

def test_timer_continues_after_refresh(client):
    h, tid, url = start(client)
    first = client.get(url, headers=h).json()["seconds_left"]
    assert client.post(f"/api/assessments/{tid}/start", headers=h).json()["attempt_id"] == int(url.split("/")[-1])
    again = client.get(url, headers=h).json()["seconds_left"]
    assert 590 < again < first <= 600


def test_saved_answers_survive_refresh_and_expired_test_is_graded(client):
    h, _, url = start(client)
    first = right_answers(client.get(url, headers=h).json())[0]
    assert client.put(url + "/answers", headers=h, json=first).status_code == 204
    assert client.get(url, headers=h).json()["answers"] == {str(first["question_id"]): first["selected_index"]}
    expire(url)
    assert client.put(url + "/answers", headers=h, json=first).status_code == 409
    assert client.get(url, headers=h).json()["submitted"] is True
    with SessionLocal() as db:
        attempt = db.get(Attempt, int(url.split("/")[-1]))
        assert (attempt.correct_count, attempt.total_questions, attempt.passed) == (1, 6, False)


def test_late_submission_ignores_new_answers(client):
    h, _, url = start(client)
    answers = right_answers(client.get(url, headers=h).json())
    expire(url)
    assert client.post(url + "/submit", headers=h, json={"answers": answers}).status_code == 200
    with SessionLocal() as db:
        assert db.get(Attempt, int(url.split("/")[-1])).correct_count == 0


def test_duplicate_submission_is_refused(client):
    h, tid, url = start(client)
    answers = {"answers": right_answers(client.get(url, headers=h).json())}
    assert client.post(url + "/submit", headers=h, json=answers).status_code == 200
    assert client.post(url + "/submit", headers=h, json=answers).status_code == 409
    assert client.put(url + "/answers", headers=h, json=answers["answers"][0]).status_code == 409
    # Starting again returns the finished attempt instead of a new one.
    assert client.post(f"/api/assessments/{tid}/start", headers=h).json()["attempt_id"] == int(url.split("/")[-1])


@pytest.mark.skipif(is_sqlite, reason="row locks need PostgreSQL")
def test_simultaneous_starts_and_submissions(client):
    h = login(client, "student")
    tid = course_tests(client, "student", "PY101")["Python Practice Quiz"]["id"]
    with ThreadPoolExecutor(8) as pool:
        starts = list(pool.map(lambda _: client.post(f"/api/assessments/{tid}/start", headers=h), range(8)))
        assert {r.status_code for r in starts} == {200} and len({r.json()["attempt_id"] for r in starts}) == 1
        url = f"/api/attempts/{starts[0].json()['attempt_id']}/submit"
        codes = sorted(r.status_code for r in pool.map(lambda _: client.post(url, headers=h, json={}), range(8)))
    assert codes == [200] + [409] * 7


# ---------------------------------------------------------------- hidden answers

def test_answers_stay_hidden_until_release(client):
    h, tid, url = start(client)
    teacher = login(client, "instructor")
    paper = client.get(url, headers=h)
    assert "correct" not in paper.text and "explanation" not in paper.text
    assert client.get(f"/api/assessments/{tid}", headers=h).status_code == 403
    assert client.get(f"/api/assessments/{tid}/results", headers=h).status_code == 403
    assert client.post(f"/api/assessments/{tid}/release", headers=teacher).status_code == 409  # still in progress

    before = client.get("/api/dashboard/student", headers=h).json()["summary"]
    client.post(url + "/submit", headers=h, json={"answers": right_answers(paper.json())})
    assert client.get(url + "/result", headers=h).status_code == 403
    listed = course_tests(client, "student", "PY101")["Python Practice Quiz"]
    assert listed["state"] == "submitted" and "percent" not in listed
    assert client.get("/api/dashboard/student", headers=h).json()["summary"] == before

    assert client.post(f"/api/assessments/{tid}/release", headers=teacher).status_code == 200
    result = client.get(url + "/result", headers=h).json()
    assert (result["percent"], result["passed"]) == (100.0, True) and "correct_index" in result["questions"][0]
    # Answers are public now, so nobody else can start.
    assert client.post(f"/api/assessments/{tid}/start", headers=login(client, "divya")).status_code == 409


def test_students_cannot_open_each_others_attempts(client):
    _, _, url = start(client)
    other = login(client, "divya")
    for res in (client.get(url, headers=other), client.get(url + "/result", headers=other),
                client.post(url + "/submit", headers=other, json={})):
        assert res.status_code == 404
    assert client.post(url + "/submit", headers=login(client, "instructor"), json={}).status_code == 403
    ml = course_tests(client, "divya", "ML301")["Evaluation Checkpoint"]["id"]
    assert client.post(f"/api/assessments/{ml}/start", headers=login(client, "student")).status_code == 404


# ---------------------------------------------------------------- AI questions and approval

def test_ai_question_needs_approval_before_publishing(client, monkeypatch):
    bad = {**GOOD, "correct_index": 9}
    calls = fake_ai(monkeypatch, json.dumps({"questions": [GOOD, bad]}))
    h, cid = login(client, "instructor"), course_id(client, "PY101")
    base = f"/api/courses/{cid}"
    topic = client.get(base + "/topics", headers=h).json()[1]["id"]
    note = next(m for m in client.get(base + "/materials", headers=h).json() if m["title"] == "For loops and while loops")
    made = client.post(base + "/questions/generate", headers=h,
                       json={"topic_id": topic, "difficulty": "easy", "count": 2, "material_id": note["id"]})
    assert made.status_code == 201, made.text
    assert len(made.json()) == 1  # the invalid one was dropped
    q = made.json()[0]
    assert (q["status"], q["source"]) == ("draft", "ai")
    sent = json.dumps(calls[0][1]["json"])
    assert "A while loop repeats" in sent and "fake-key" not in calls[0][0]

    test = {"title": "New test", "duration_minutes": 5, "passing_percent": 50, "question_ids": [q["id"]]}
    assert client.post(base + "/assessments", headers=h, json=test).status_code == 400

    edited = {"text": "Edited question text?", "options": ["x", "y"], "correct_index": 1, "topic_id": topic, "difficulty": "hard"}
    assert client.put(f"{base}/questions/{q['id']}", headers=h, json=edited).json()["status"] == "draft"
    status = f"{base}/questions/{q['id']}/status"
    client.post(status, headers=h, json={"status": "approved"})
    tid = client.post(base + "/assessments", headers=h, json=test).json()["id"]
    assert "New test" not in course_tests(client, "student", "PY101")  # drafts are invisible

    client.post(status, headers=h, json={"status": "draft"})  # approval withdrawn
    assert client.post(f"/api/assessments/{tid}/publish", headers=h).status_code == 409
    client.post(status, headers=h, json={"status": "approved"})
    assert client.post(f"/api/assessments/{tid}/publish", headers=h).status_code == 200
    # Locked once published.
    assert client.put(f"{base}/questions/{q['id']}", headers=h, json=edited).status_code == 409
    assert client.put(f"/api/assessments/{tid}", headers=h, json=test).status_code == 409
    assert client.delete(f"{base}/questions/{q['id']}", headers=h).status_code == 409


def test_ai_errors_are_explained(client, monkeypatch):
    h, cid = login(client, "instructor"), course_id(client, "PY101")
    topic = client.get(f"/api/courses/{cid}/topics", headers=h).json()[0]["id"]
    body = {"topic_id": topic, "difficulty": "easy", "count": 1}
    url = f"/api/courses/{cid}/questions/generate"

    monkeypatch.setattr(settings, "gemini_api_key", "")
    assert "not set up" in client.post(url, headers=h, json=body).json()["detail"]
    calls = fake_ai(monkeypatch, "", status=429)
    res = client.post(url, headers=h, json=body)
    assert res.status_code == 503 and "limit" in res.json()["detail"]
    assert len(calls) == 2  # tried the second model too
    fake_ai(monkeypatch, "this is not json")
    assert client.post(url, headers=h, json=body).status_code == 503
    monkeypatch.setattr(settings, "ai_questions_per_day", 0)
    assert client.post(url, headers=h, json=body).status_code == 429
    assert client.post(url, headers=login(client, "student"), json=body).status_code == 403


def test_question_validation():
    for change in ({"options": ["a", "a"]}, {"correct_index": 4}, {"options": ["only"]}, {"text": "  "}):
        with pytest.raises(ValueError):
            QuestionBody.model_validate({**GOOD, **change})


# ---------------------------------------------------------------- statistics

def test_statistics_come_from_the_database(client):
    data = client.get("/api/dashboard/student", headers=login(client, "student")).json()
    scores = {t["topic"]: (t["correct"], t["total"], t["weak"]) for t in data["topics"]}
    assert scores["Loops"] == (3, 4, False) and scores["Functions"] == (1, 4, True)
    # Fundamentals 8/12, SQL 8/12 and Data Structures 9/12
    assert data["summary"] == {"tests": 3, "average": 69.4, "pass_rate": 100.0}
    assert {r["topic"] for r in data["recommendations"]} == {"Functions", "Normalization"}
    assert all(r["materials"] for r in data["recommendations"])
    assert len(data["to_take"]) == 4


def test_average_is_not_built_from_rounded_scores():
    rows = [{"correct": 0, "total": 6}, {"correct": 4, "total": 12}]
    assert average_score(rows) == 16.7  # averaging 0 and 33.3 would give 16.6


def test_exactly_50_percent_is_not_weak(client):
    data = client.get("/api/dashboard/staff", headers=login(client, "instructor")).json()
    farhan = next(s for s in data["students"] if s["name"] == "Farhan Ali")
    assert farhan["weak_topics"] == ["Loops", "Functions"]  # Variables is 2/4
    assert {s["course_code"] for s in data["students"]} == {"PY101", "DB201", "DS102"}
    assert data["summary"]["to_review"] == 4 and data["summary"]["tests"] == 22


def test_report_filters_and_csv(client):
    h = login(client, "instructor")
    report = client.get("/api/reports/results?passed=false", headers=h).json()
    assert report["rows"] and all(r["percent"] < 50 for r in report["rows"])
    assert client.get("/api/reports/results?search=meera", headers=h).json()["summary"]["tests"] == 2
    ml = course_id(client, "ML301")
    assert client.get(f"/api/reports/results?course_id={ml}", headers=h).json()["rows"] == []  # not their course
    text = client.get("/api/reports/results.csv?passed=false", headers=h).text
    assert "Farhan Ali" in text and text.count("\n") == len(report["rows"]) + 1
    assert client.get("/api/reports/results", headers=login(client, "student")).status_code == 403
    assert client.get("/api/reports/results", headers=login(client, "admin")).json()["summary"]["tests"] == 41
