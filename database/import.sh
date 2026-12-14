#!/usr/bin/env bash
set -Eeuo pipefail

# Run from any directory: MONGO_URI="mongodb://localhost:27017/learncode" bash database/import.sh
# Import selected collections only: bash database/import.sh courses lessons
# Merge by _id so existing records are updated without deleting fields omitted by seed files.
cd "$(dirname "${BASH_SOURCE[0]}")"
URI="${MONGO_URI:-mongodb://localhost:27017/learncode}"
if (($#)); then
  collections=("$@")
else
  collections=(users instructor_profiles categories courses chapters lessons orders payments enrollments quizzes questions quiz_results lesson_progress reviews)
fi

for collection in "${collections[@]}"; do
  file="${collection}.json"
  if [[ ! -f "$file" ]]; then
    printf 'Seed file not found: %s\n' "$file" >&2
    exit 1
  fi
  printf 'Merging %s by _id...\n' "$collection"
  mongoimport --uri "$URI" --collection "$collection" --file "$file" --jsonArray --mode=merge --upsertFields=_id --stopOnError
done
