def main():
    out = []
    for ch in "añ😀":
        out.append(ch)
    for item in (1, "x"):
        out.append(item)
    for key in {"a": 1, "b": 2}:
        out.append(key)
    for key, value in {"a": 1, "b": 2}.items():
        out.append((key, value))
    for value in {"a": 1, "b": 2}.values():
        out.append(value)
    for key in {1: "p", 2: "q"}.keys():
        out.append(key)
    total = 0
    for row in [[1, 2], [3, 4]]:
        for cell in row:
            total += cell
    out.append(total)
    for first, second in [(1, 2), [3, 4]]:
        out.append(first + second)
    return out
