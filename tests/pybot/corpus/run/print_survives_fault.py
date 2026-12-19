def tally(items):
    total = 0
    for item in items:
        print("item", item)
        total += 10 // item
    return total


def main():
    return tally([5, 2, 0, 1])
