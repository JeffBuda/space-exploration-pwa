def main():
    xs = [1]
    xs += [2, 3]
    xs += (4,)
    xs += "ab"
    xs += {"k": 1}
    xs += {"v": 2}.values()
    xs += []
    ys = [1, 2]
    ys *= 2
    zs = [5]
    zs *= 0
    t = (1,)
    t += (2, 3)
    t *= 2
    s = "ab"
    s += "cd"
    s *= 2
    d = {"n": 1}
    d["n"] += 41
    d["m"] = "x"
    d["m"] += "y"
    nested = {"list": [1]}
    nested["list"] += [2]
    nested["list"][0] += 10
    return [list(xs), list(ys), list(zs), t, s, dict(d), dict(nested)]
