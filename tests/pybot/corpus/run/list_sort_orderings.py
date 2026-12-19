def main():
    words = ["pear", "Apple", "fig", "apple", "😀", "￿", "", "b", "B"]
    words.sort()
    pairs = [(2, "b"), (1, "z"), (2, "a"), (1, "a"), (2, "b")]
    pairs.sort()
    rows = [[2, 1], [1, 5], [1, 2], [2], [], [1, 2, 0]]
    rows.sort()
    numbers = [5, 2.5, 2, -1, 0.0, True, 10, 3.0, 1e3, -2.5]
    numbers.sort()
    bits = [True, False, True, False]
    bits.sort()
    big = [9, 3, 7, 1, 8, 2, 6, 4, 5, 0]
    big.sort()
    return [list(words), list(pairs), list(rows), list(numbers), list(bits), list(big)]
