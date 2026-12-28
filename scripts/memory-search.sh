#!/bin/bash
# memory-search.sh — pixel's queryable Memory layer: BM25 search over the EXPERTISE BRAIN.
# Usage: ./scripts/memory-search.sh "query" [--limit N] [--verbose]
#
# Searches the six brain/*.md files (pixel's competence — NOT git/code history):
#   EXPERTISE-MAP, BATTLE-TESTED-SCENARIOS, KNOWN-PITFALLS, OPINIONS,
#   GAPS-AND-DISPUTES, TOOL-MATRIX (+ the MOC and any ORG_* notes).
# Scoring: term frequency x recency x source weight (BM25-style)
# Returns: top N results (default 5) with file path + surrounding context.
# This is the same layer the obsidian MCP (VAULT_PATH=./brain) and the
# pixel_brain_search MCP verb expose. Mirrors HARNESS-OVERRIDES Memory ✅.

set -euo pipefail

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BRAIN_DIR="$PROJECT_DIR/brain"

# Parse arguments
QUERY=""
LIMIT=5
VERBOSE=false

while [[ $# -gt 0 ]]; do
  case "$1" in
    --limit)
      LIMIT="$2"
      shift 2
      ;;
    --verbose)
      VERBOSE=true
      shift
      ;;
    --help|-h)
      echo "Usage: memory-search.sh \"query\" [--limit N] [--verbose]"
      echo ""
      echo "pixel's queryable Memory layer — BM25 over the expertise brain (brain/*.md):"
      echo "  - brain/EXPERTISE-MAP.md (the 8-job pixel loop)"
      echo "  - brain/BATTLE-TESTED-SCENARIOS.md (S1-S20 golden scenarios)"
      echo "  - brain/KNOWN-PITFALLS.md (the silent-failure grep-set + version gotchas)"
      echo "  - brain/OPINIONS.md (the always-X/never-Y taste stances)"
      echo "  - brain/GAPS-AND-DISPUTES.md (where sources disagree)"
      echo "  - brain/TOOL-MATRIX.md (default vs alts + ecosystem watch)"
      echo "  - brain/MOC - pixel.md, brain/ORG_*.md (hub + org context)"
      echo ""
      echo "Options:"
      echo "  --limit N    Return top N results (default: 5)"
      echo "  --verbose    Show scoring details"
      exit 0
      ;;
    *)
      QUERY="$1"
      shift
      ;;
  esac
done

if [ -z "$QUERY" ]; then
  echo "Error: No query provided"
  echo "Usage: memory-search.sh \"query\" [--limit N] [--verbose]"
  exit 1
fi

# Split query into individual terms for scoring
IFS=' ' read -ra TERMS <<< "$QUERY"

# Temp file for results
RESULTS_FILE=$(mktemp)
trap "rm -f $RESULTS_FILE" EXIT

# Source weight map (higher = more authoritative). pixel ranks the named-stance
# brain files highest — they carry the version-keyed gotchas + golden scenarios.
weight_for_source() {
  local file="$1"
  case "$file" in
    */brain/KNOWN-PITFALLS.md)          echo 5 ;;  # the silent-failure grep-set + gotchas
    */brain/BATTLE-TESTED-SCENARIOS.md) echo 5 ;;  # S1-S20 golden scenarios (the evidence)
    */brain/OPINIONS.md)                echo 4 ;;  # the taste stances (always-X/never-Y)
    */brain/EXPERTISE-MAP.md)           echo 4 ;;  # the 8-job loop
    */brain/TOOL-MATRIX.md)             echo 3 ;;  # default vs alts + ecosystem watch
    */brain/GAPS-AND-DISPUTES.md)       echo 3 ;;  # where sources disagree
    */brain/*)                          echo 2 ;;  # MOC, ORG_* context notes
    *)                                  echo 1 ;;
  esac
}

# Recency weight: files modified recently score higher
recency_weight() {
  local file="$1"
  if [ ! -f "$file" ]; then
    echo 1
    return
  fi
  local age_days
  # macOS stat
  if stat -f %m "$file" >/dev/null 2>&1; then
    local mod_epoch
    mod_epoch=$(stat -f %m "$file")
    local now_epoch
    now_epoch=$(date +%s)
    age_days=$(( (now_epoch - mod_epoch) / 86400 ))
  else
    # Linux fallback
    age_days=$(( ($(date +%s) - $(stat -c %Y "$file")) / 86400 ))
  fi

  if [ "$age_days" -le 1 ]; then
    echo 10
  elif [ "$age_days" -le 3 ]; then
    echo 8
  elif [ "$age_days" -le 7 ]; then
    echo 6
  elif [ "$age_days" -le 14 ]; then
    echo 4
  elif [ "$age_days" -le 30 ]; then
    echo 2
  else
    echo 1
  fi
}

# Count the lines that hold each term, for every file at once (BM25-like term frequency).
# One grep for each term: one for each term and file made a long question take longer than its time limit.
TF=()
score_files() {
  local term hits i
  for term in "${TERMS[@]}"; do
    i=0
    while IFS= read -r hits; do
      TF[i]=$((${TF[i]:-0} + hits))
      i=$((i + 1))
    done < <(grep -chiF -- "$term" "${FILES[@]}" 2>/dev/null)
  done
}

# Extract context around the best match in a file
extract_context() {
  local file="$1"
  local context_lines=2

  # Find the line with the most query terms
  local best_line=0
  local best_score=0
  shopt -s nocasematch # for the [[ ]] below; this function runs in a subshell

  while IFS= read -r line_data; do
    local line_num="${line_data%%:*}"
    local line_content="${line_data#*:}"
    local line_score=0

    for term in "${TERMS[@]}"; do
      if [[ "$line_content" == *"$term"* ]]; then
        line_score=$((line_score + 1))
      fi
    done

    if [ "$line_score" -gt "$best_score" ]; then
      best_score=$line_score
      best_line=$line_num
    fi
  done < <(grep -niF -- "${TERMS[0]}" "$file" 2>/dev/null | head -20)

  if [ "$best_line" -gt 0 ]; then
    local start=$((best_line - context_lines))
    [ "$start" -lt 1 ] && start=1
    local end=$((best_line + context_lines))
    sed -n "${start},${end}p" "$file" 2>/dev/null
  fi
}

# Build file list to search — the expertise BRAIN (brain/*.md), not code/git history.
FILES=()

# The six Wave-R brain files + the MOC + any ORG_* context notes.
for f in "$BRAIN_DIR"/*.md; do
  [ -f "$f" ] && [ -r "$f" ] && FILES+=("$f")
done

# Score each file
score_files
for n in "${!FILES[@]}"; do
  file="${FILES[n]}"
  tf_score=${TF[n]:-0}
  [ "$tf_score" -eq 0 ] && continue

  src_weight=$(weight_for_source "$file")
  rec_weight=$(recency_weight "$file")

  # Combined score: tf * source_weight * recency_weight
  combined=$((tf_score * src_weight * rec_weight))

  # Relative path for display
  rel_path="${file#$PROJECT_DIR/}"

  echo "$combined|$rel_path|$tf_score|$src_weight|$rec_weight" >> "$RESULTS_FILE"
done

# Sort by score descending and take top N
if [ ! -s "$RESULTS_FILE" ]; then
  echo "No results found for: $QUERY"
  exit 0
fi

echo "=== Memory Search: \"$QUERY\" ==="
echo ""

RANK=0
sort -t'|' -k1 -nr "$RESULTS_FILE" | head -"$LIMIT" | while IFS='|' read -r score path tf sw rw; do
  RANK=$((RANK + 1))
  echo "[$RANK] $path (score: $score)"

  if [ "$VERBOSE" = true ]; then
    echo "    term_freq=$tf  source_wt=$sw  recency_wt=$rw"
  fi

  # Show context
  full_path="$PROJECT_DIR/$path"
  context=$(extract_context "$full_path")
  if [ -n "$context" ]; then
    echo "    ---"
    echo "$context" | sed 's/^/    /'
    echo "    ---"
  fi
  echo ""
done

TOTAL=$(wc -l < "$RESULTS_FILE" | tr -d ' ')
echo "Found $TOTAL matching files. Showing top $LIMIT."
