import re
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "src" / "shell.html"
text = root.read_text(encoding="utf-8")
parts = re.split(r"<script>", text, maxsplit=1)
head = parts[0].rstrip()
shell = (
    head
    + """

<script>
/*__CORE__*/
</script>
<script>
/*__APP__*/
</script>
</body>
</html>
"""
)
root.write_text(shell, encoding="utf-8")
print("fixed shell", len(shell))