def show(label, value):
    print(label, value)
    return value


def main():
    show("count", len([1, 2]))
    show("empty", "")
    print()
    print(None, True, [1, "a"])
    print(1 / 4, 2 ** 3, -7 // 2)
    return show("done", 3)
