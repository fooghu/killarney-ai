#!/bin/bash
# Usage: baseline.sh out.tsv  — snapshot SEO basics of every sitemap URL on killarney.ai
out=$1
printf "url\tstatus\tfinal_url\ttitle\ttitle_len\tdesc_len\th1_count\tcanonical\twords\tbytes\tsecs\n" > "$out"
for u in $(curl -s https://www.killarney.ai/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//'); do
  f=$(mktemp)
  meta=$(curl -sL -o "$f" -w '%{http_code}\t%{url_effective}\t%{size_download}\t%{time_total}' "$u")
  t=$(grep -o '<title>[^<]*' "$f" | head -1 | sed 's/<title>//')
  d=$(grep -io '<meta name="description" content="[^"]*' "$f" | head -1 | sed 's/.*content="//')
  h1=$(grep -io '<h1' "$f" | wc -l)
  c=$(grep -io '<link rel="canonical" href="[^"]*' "$f" | head -1 | sed 's/.*href="//')
  w=$(sed -e 's/<script.*<\/script>//g' -e 's/<style.*<\/style>//g' -e 's/<[^>]*>/ /g' "$f" | wc -w)
  IFS=$'\t' read code final size secs <<< "$meta"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$u" "$code" "$final" "$t" "${#t}" "${#d}" "$h1" "$c" "$w" "$size" "$secs" >> "$out"
  rm -f "$f"
done
