def main():
    d = {"b": 1, "a": 2, 3: "three"}
    out = []
    out.append([d.get("b"), d.get("zz"), d.get("zz", "dflt"), d.get(3), d.get(4, 0)])
    d["c"] = 5
    d["b"] = 10
    out.append(list(d.keys()))
    out.append(list(d.values()))
    out.append(list(d.items()))
    out.append([d.pop("a"), d.pop("nope", "gone"), d.pop(3), d.pop(99, None)])
    out.append(list(d.items()))
    d["a"] = 0
    out.append(list(d.keys()))
    out.append([d.setdefault("a", 100), d.setdefault("n"), d.setdefault("m", 7), d.setdefault("m", 8)])
    d.update({"b": 11, "z": 26})
    d.update([("y", 25), ["x", 24]])
    d.update()
    d.update(())
    out.append(list(d.items()))
    out.append([len(d), len(d.keys()), len(d.values()), len(d.items()), len({})])
    out.append([("b" in d), ("q" in d), (3 in d), ("b" in d.keys()), (11 in d.values()), (("b", 11) in d.items()), (("b", 12) in d.items()), (5 in d.keys())])
    return out
