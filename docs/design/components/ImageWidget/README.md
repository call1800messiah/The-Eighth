# ImageWidget

Images attached to a place, quest or note.

- **Orte, Abenteuer:** a widget in the side column with three columns of 4:3 thumbnails, the first 12 (display images first). The head shows the count and "Alle n in der Galerie" (or "In der Galerie" when all are shown); + uploads an image already tagged with the entity.
- **Empty:** for players the whole widget is gone (empty is invisible). The GM and whoever may attach images see only the head with "Bild hinzufügen", no empty box.
- **Notizen:** a strip of small thumbnails (`te-thumbs--strip`) at the bottom of the note card, only when the note has images.
- **Personen:** the Bilder tab uses ImageGrid instead, so portraits and banners are never cropped.
- Every thumbnail opens the Lightbox over the page.
