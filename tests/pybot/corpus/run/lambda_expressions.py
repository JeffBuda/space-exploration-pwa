def apply_all(fns):
    out = []
    for fn in fns:
        out.append(fn())
    return out


def make_adder(base):
    return lambda x, step=1: base + x * step


def main():
    add_five = make_adder(5)
    bonus = 3
    fns = [
        lambda: add_five(2),
        lambda: add_five(2, step=4),
        lambda: (lambda a: lambda b: a + b + bonus)(10)(20),
    ]
    return apply_all(fns)
