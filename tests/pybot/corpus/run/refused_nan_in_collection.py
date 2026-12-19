def main():
    huge = 1e308 * 10
    first = huge - huge
    second = huge - huge
    return [first] == [second]
