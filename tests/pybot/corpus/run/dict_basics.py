def main():
    d = {"b": 1, "a": 2}
    d["c"] = 3
    fetched = d.get("z", 0)
    removed = d.pop("b")
    return [list(d.keys()), list(d.values()), fetched, removed, "a" in d]
