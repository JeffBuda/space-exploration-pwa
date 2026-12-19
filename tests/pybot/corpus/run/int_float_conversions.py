def main():
    return [
        int(2.9), int(-2.9), int(-0.5), int(0.99999), int(True),
        int(5), int(), int("12"), int("-12"), int("+7"),
        int("007"), int("-0"), float(3), float(True), float(2.5),
        float(), float("1.5"), float("-1.5"), float("+.5"), float("5."),
        float("1e5"), float("1E-2"), float("007.50"), str(float("1e400")), bool(0),
        bool(0.0), bool(-0.0), bool(0.1), bool(-3), bool(),
        int(1e15), int(-1e15), int(9007199254740991.0),
    ]
