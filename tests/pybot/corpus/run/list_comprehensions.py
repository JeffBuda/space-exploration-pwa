def main():
    x = [1, 2, 3]
    doubled = [x * 2 for x in x]
    filtered = [n for n in range(10) if n > 2 if n % 2 == 0]
    pairs = [(a, b) for a in [1, 2] for b in [10, 20] if a + b > 11]
    prices = {"Fe": 5, "Cu": 0, "Au": 3}
    symbols = [k for k, v in prices.items() if v > 0]
    matrix = [[i * j for j in range(1, 4)] for i in range(1, 3)]
    return [x, doubled, filtered, pairs, symbols, matrix]
