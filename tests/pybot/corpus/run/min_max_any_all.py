def main():
    return [
        min(3, 1.0, 2),
        max("pear", "apple"),
        max([2, 9], [2, 10]),
        any([0, "", None]),
        all([]),
        any([]),
        all([1, "x"]),
        abs(-7),
        abs(True),
        abs(-0.0),
    ]
