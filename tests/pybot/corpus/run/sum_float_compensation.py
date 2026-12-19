def main():
    return [
        sum([0.1] * 10),
        sum([0.1, 0.2, 0.3]),
        sum([1, 0.5, 2]),
        sum([1e100, 1.0, -1e100]),
        sum([], 0.5),
        sum([True, True], 1),
        sum(range(5)),
        sum([0.5, 1], 2),
    ]
