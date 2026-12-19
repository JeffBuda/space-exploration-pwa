def main():
    names = ["ann", "bob", "cy"]
    ages = [31, 27]
    pairs = list(zip(names, ages))
    indexed = list(enumerate(names, 1))
    backwards = list(reversed(names))
    table = dict(zip(names, ages))
    return [pairs, indexed, backwards, table, len(list(zip()))]
