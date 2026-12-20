def keep(v):
    return v

def main():
    a = [0]
    b = [0]
    c = [0]
    p = {'k': 0}
    q = {'k': 0}
    a.append(9)
    c = c + [a.pop()]
    a = list(a)
    b += c
    return [a, b, c, p, q]
