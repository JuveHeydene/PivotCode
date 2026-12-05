#!/usr/bin/env bash
# Phase 24, étape 3 : comment les fichiers de test des cahiers des charges ont été fabriqués.
# Tous viennent de wax-awa.md (écrit à la main) et de VRAIS outils : pandoc, LibreOffice,
# ImageMagick, Ghostscript, poppler. Relancer ce script refait les mêmes fichiers.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d)
trap 'rm -r -- "$tmp"' EXIT

pandoc wax-awa.md -o wax-awa.docx                                  # Word (pandoc)
pandoc wax-awa.md -o wax-awa.odt                                   # OpenDocument : refusé, avec un message
libreoffice --headless --convert-to pdf wax-awa.docx >/dev/null    # PDF avec du texte (LibreOffice Writer)

# Un SCAN simulé : la page rendue à 150 ppp, en gris, tournée de 0,9°, bruitée, floutée, en JPEG 70.
pdftoppm -r 150 -png -singlefile wax-awa.pdf "$tmp/page"
convert "$tmp/page.png" -colorspace Gray -background white -rotate 0.9 -attenuate 0.35 +noise Gaussian \
  -blur 0x0.5 -level 8%,92% -quality 70 wax-awa-scan.jpg
convert wax-awa-scan.jpg -density 150 -units PixelsPerInch wax-awa-scan.pdf   # un PDF SANS texte

# Un PDF MÉLANGÉ de 11 pages : 1 page de texte, 1 page vide, 9 petites pages scannées.
gs -q -o "$tmp/vide.pdf" -sDEVICE=pdfwrite -c showpage
convert wax-awa-scan.jpg -resize x400 -quality 60 "$tmp/petit.jpg"
for i in 1 2 3 4 5 6 7 8 9; do cp "$tmp/petit.jpg" "$tmp/p$i.jpg"; done
convert "$tmp"/p?.jpg -density 50 "$tmp/scans.pdf"
pdfunite wax-awa.pdf "$tmp/vide.pdf" "$tmp/scans.pdf" melange.pdf

# Un PDF protégé par un mot de passe.
gs -q -o protege.pdf -sDEVICE=pdfwrite -sOwnerPassword=proprietaire -sUserPassword=secret wax-awa.pdf
