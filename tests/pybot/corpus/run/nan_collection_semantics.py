def main():
    huge = 1e308 * 10
    nan = huge - huge
    return [[nan] == [nan], nan == nan, nan in [nan], [nan, 1] == [nan, 2], [nan] == [1.0], nan in [1, 2], [nan].count(1)]
