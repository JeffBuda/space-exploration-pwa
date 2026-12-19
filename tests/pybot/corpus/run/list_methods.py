def main():
    xs = [1, 2]
    xs.append(3)
    xs.extend([4, 5])
    xs.insert(0, 0)
    last = xs.pop()
    xs.remove(2)
    return [xs, last, xs.index(3), xs.count(1)]
