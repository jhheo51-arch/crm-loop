"""Print cell differences between the published CSV and generated CSV on stdin."""
import csv
import io
import json
import sys
from pathlib import Path


def records(data):
    reader = csv.DictReader(io.StringIO(data.decode("utf-8-sig"), newline=""))
    result = {}
    for row in reader:
        customer = row["가상 고객"]
        if customer in result:
            raise ValueError(f"중복 고객: {customer}")
        result[customer] = row
    return result


def display(value):
    return "(없음)" if value is None else json.dumps(value, ensure_ascii=False)


def main():
    expected = records(Path(sys.argv[1]).read_bytes())
    actual = records(sys.stdin.buffer.read())
    differences = []
    for customer in dict.fromkeys([*expected, *actual]):
        if customer not in expected or customer not in actual:
            differences.append(f"고객 {customer} | " + ("추가된 행" if customer in actual else "누락된 행"))
            continue
        before, after = expected[customer], actual[customer]
        for column in dict.fromkeys([*before, *after]):
            if before.get(column) != after.get(column):
                differences.append(f"고객 {customer} | {column} | 기준값 {display(before.get(column))} | 실제값 {display(after.get(column))}")
    print("\n".join(differences) or "고객별 셀 값은 같습니다. 행 순서 또는 CSV 바이트 형식을 확인하세요.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
