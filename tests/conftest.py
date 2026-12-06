import pytest

from server import create_app
from server.extensions import db


@pytest.fixture()
def app():
    app = create_app({
        "TESTING": True,
        "JUDGE_ENABLED": False,
        "SQLALCHEMY_DATABASE_URI": "sqlite:///:memory:",
        "JWT_SECRET_KEY": "test-secret-key-at-least-32-bytes-long",
    })
    with app.app_context():
        yield app
        db.session.remove()
        db.drop_all()


@pytest.fixture()
def client(app):
    return app.test_client()
