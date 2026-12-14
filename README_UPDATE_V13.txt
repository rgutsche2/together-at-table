Version 1.3 — Löschen und optionale KI-Rezeptanalyse

1. SQL-Update 06 im Supabase SQL Editor ausführen (05 muss bereits installiert sein).
2. Löschen und Archivieren stehen dann ohne KI-API zur Verfügung.
3. Für KI: OpenAI API-Projekt und API-Schlüssel mit aktivem Guthaben/Zugriff einrichten.
4. Supabase > Edge Functions > Secrets: OPENAI_API_KEY hinzufügen. Schlüssel niemals im Browser oder öffentlichen GitHub ablegen.
5. Edge Functions > Deploy a new function > Via Editor: Funktion tat-recipe-ai anlegen und den Inhalt von supabase/functions/tat-recipe-ai/index.ts übernehmen. Bei Verwendung neuer Publishable Keys ggf. Gateway-JWT-Verifizierung deaktivieren; die Funktion prüft selbst Auth-Benutzer und Haushaltszugehörigkeit, bevor sie ein Bild liest oder KI aufruft.
6. In der App KI-Rezept vorschlagen wählen. Bild und Notiz werden nach Bestätigung an OpenAI gesendet. 10 Versuche pro Haushalt/UTC-Tag. API-Abrechnung separat prüfen. Entwurf prüfen, speichern und ins Kochbuch übernehmen.
7. App und neue SQL-Regeln mit beiden Konten testen. Keine Live-Tests mit echter Datenbank durchgeführt.

Löschen betrifft unkonvertierte Kochideen. Fotos werden nur gelöscht, wenn kein Rezept/keine Idee sie mehr referenziert. Bei fehlgeschlagener Storage-Bereinigung erscheint ein Hinweis. Chat-Nachrichten bleiben erhalten. Bereits umgewandelte Rezepte werden nicht entfernt.
