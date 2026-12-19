def main():
    total = 0
    for i in range(10):
        if i == 5:
            break
        total += i
    evens = []
    n = 0
    while n < 6:
        n += 1
        if n % 2:
            continue
        evens.append(n)
    return [total, evens]
