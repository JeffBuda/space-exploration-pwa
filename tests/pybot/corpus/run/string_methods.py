def main():
    s = "  Mixed Case  "
    return [s.strip(), s.strip().upper(), s.strip().lower(), "aXa".replace("a", "b"), "go".startswith("g"), "go".endswith("x")]
