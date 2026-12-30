export const README_TEXT = `# Torpkassans data

Den här mappen innehåller hela torpkassan. Allt är vanliga filer som går att läsa utan programmet.

- \`installningar.json\`: medlemmar, familjer, plan för månadsbelopp, kategorier och ingående saldo
- \`poster/\`: en fil per kostnad, intäkt eller inbetalning
- \`underlag/\`: fakturor och kvitton i original
- \`resultat/<år>.html\`: rapporten för året, öppnas i en webbläsare
- \`resultat/<år>.json\`: samma siffror för datorer

\`installningar.json\`, \`poster/\` och \`underlag/\` är källan. \`resultat/\` räknas fram ur dem och kan
alltid göras om.

## Så läser du posterna

- Belopp är heltal i öre: \`130000\` är 1 300 kr.
- Datum skrivs \`ÅÅÅÅ-MM-DD\` och månader \`ÅÅÅÅ-MM\`.
- \`belopp\` är inklusive moms, och \`moms\` är momsen som ingår i beloppet.
- \`total\` på en kostnad är summan av dess \`delar\`.
- \`fallerPa\` är \`"alla"\` eller en lista med familjer i \`brukare\`, som delar lika.
- \`lopande: false\` är en engångskostnad.
- \`uppskattad: true\` är en uppskattning. Den räknas i jämförelsen med planen, men aldrig i kassans
  saldo eller på skattesidan.

## Så räknas summorna

- Kassans saldo = ingående saldo + inbetalningar + intäkter − kostnader betalda av kassan. Hela
  beloppet räknas på betalningsdagen (\`datum\`).
- Löpande kostnader sprids lika över månaderna i sin \`period\`. En månad som bara delvis ingår räknas
  efter sin andel av dagarna, första och sista dagen inräknade.
- När ett belopp delas avrundas delarna nedåt till hela ören. Överblivna ören går till de delar som
  avrundades mest, och vid lika till den som står först.
- Täckning = medlemmarnas månadsbelopp under året ÷ löpande kostnader som faller på alla.
- Familjens kostnadsandel = familjens andel av löpande kostnader på alla + dess del av
  brukskostnaderna.
- Kvar att betala = förväntat sedan planens första månad − inbetalt − egna utlägg. Insatser räknas
  inte av.
- Egna utlägg är kostnader där \`betaldAv\` är en medlem.
`;
