# Planungszwischenstand – 01.12.2026

**Die Planung läuft weiter; der Gesamtplan ist noch nicht final freigegeben.**
Dieser Repository-Zwischenstand dient der Weiterarbeit von außerhalb.
Er ist keine Freigabe zur Implementierung, Veröffentlichung oder Installation.

## Einstieg und verbindliche Präzisierungen

- [Masterplan V0.2](MASTERPLAN_V0_2.md): Gesamtziel, Entwicklungsgrundsätze,
  World Core und die beiden POCs mit ihren Abnahmekriterien.
- [M0-Ergebnisse](audit/m0/README.md): abgeschlossenes Foundation-/Reuse-Audit
  als Entscheidungsgrundlage, mit konkreten Befunden und verbleibenden Gates.
- [Implementierungsplan](audit/m0/IMPLEMENTATION_PLAN.md): vorgeschlagene
  Foundation-Slices und POC-Schritte; ihre Umsetzung ist noch nicht begonnen.
- [Datenmodell](audit/m0/DATA_MODEL.md): geprüfter Schemaentwurf, keine bereits
  produktive SQLite-Migration oder fertiger Produktimporter.

Actor ist die technische Weltgrundlage und besitzt selbst keine Needs.
Das Konzept umfasst zwölf vollwertige spielrelevante NPCs, darunter Aiko,
mit individueller tiefer Simulation. Einfache Laden-/Straßen-NPCs besitzen
nur den für ihre Aufgaben benötigten Zustand. Der Spielerroboter ist ebenfalls
ein Actor. Kunden- und Mitarbeiterrollen sind unabhängig von Simulationstiefe.
PetState/PetMind sind heutige Implementierungsnamen; ihre nutzbaren Regeln
werden kontrolliert in die gemeinsame NPC-/Character-Domäne überführt.

POC A weist autonome Selbstversorgung zunächst an Aiko nach. POC B weist
den vollständigen Waren-/Verkaufsloop mit Spielerroboter und zunächst einer
SKU nach. Die zwölf Charaktere gehören bereits zum Gesamtziel; ihre komplette
inhaltliche Ausgestaltung und die volle Personalverwaltung sind keine
zusätzlichen Abnahmekriterien dieser ersten POCs.

## Nächste Planungsentscheidungen

Die [offenen Gates](audit/m0/README.md) und die Entscheidungstabelle im
[Implementierungsplan](audit/m0/IMPLEMENTATION_PLAN.md) bleiben maßgeblich:
Roboter/Aktionen, Zeit-/Pause-/Offline-Regeln, soziale Interaktionen,
Need-Balance/Migration, POC-Ware/Gebinde/Preise/Budgets, integrierte Navigation
und die erlaubten Verarbeitungswege proprietärer Quellen.
Der nächste Coding-Slice wäre F0/F1, erst nach gesondertem Auftrag.

## Repository und lokale Nachweise auseinanderhalten

Das Audit untersuchte die Ausgangsrevision
`98a93b086bcaf3dae40b7e4a82c01ab2f6eebb62` **plus vorhandene lokale Änderungen**.
Dieser Planungs-Commit übernimmt Dokumentation, nicht die noch uncommittierten
Markt-/Bewegungsänderungen. Ein frischer Checkout reproduziert deshalb nicht
automatisch den beschriebenen lokalen visuellen Kandidaten. Die
[Konbini-Integration](room/KONBINI_INTEGRATION.md) und ihre
[Abnahmeaufzeichnung](room/KONBINI_VISUAL_ACCEPTANCE.md) beschreiben diesen
lokalen Stand und seine Grenzen; die Marktposition ist akzeptiert, eine
vollständige Bewegungs-/Geräteabnahme folgt daraus nicht.

Gekaufte Assets, Original-CSV/Prefabs, Original-Masterplan, private Auditproben,
Exporte, Screenshots, Builds und Spielstände bleiben außerhalb Git, vor allem
unter `E:/CharacterChronicles/lokale-daten/`. Entsprechende lokale Links und
absolute Belegpfade in den Berichten sind Herkunftsnachweise und auf einem
anderen Rechner ohne diese Bibliothek nicht verfügbar. Die Planung und ihre
Ergebnisse sind in den Repository-Dokumenten lesbar; private Quellen werden
für eine erneute technische Prüfung oder einen Assetexport weiterhin benötigt.
