from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

    yolo_model: str = "yolo11n.pt"
    yolo_conf: float = 0.25
    yolo_iou: float = 0.45
    yolo_device: str = "cpu"

    api_host: str = "0.0.0.0"
    api_port: int = 8000

    phone_session_ttl_seconds: int = 180
    phone_short_code_digits: int = 6


settings = Settings()


def get_settings() -> Settings:
    return settings