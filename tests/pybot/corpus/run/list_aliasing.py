def main():
    first = [1]
    second = first
    second.append(2)
    copy = list(first)
    copy.append(3)
    return [first, second, copy]
