from typing import Any


class AIUsageLedger:
    def __init__(self, conn: Any) -> None:
        self.conn = conn

    def spent_today(self) -> float:
        with self.conn.cursor() as cur:
            cur.execute(
                """
                select coalesce(sum(cost_usd), 0) as spent from public.ai_usage
                where used_at >= (date_trunc('day', now() at time zone 'Asia/Tokyo') at time zone 'Asia/Tokyo')
                """
            )
            row = cur.fetchone()
        return float(row["spent"] if isinstance(row, dict) else row[0])

    def record(self, model: str, input_tokens: int, output_tokens: int, cost_usd: float) -> None:
        with self.conn.cursor() as cur:
            cur.execute(
                "insert into public.ai_usage (model, input_tokens, output_tokens, cost_usd) values (%s, %s, %s, %s)",
                (model, input_tokens, output_tokens, cost_usd),
            )
