// Mesajda bot adı ayrı bir kelime olarak geçiyor mu? ("@" zorunlu değil;
// KELİMELE / KELIMELE / kelimele'ye gibi yazımlar da sayılır.)
export const mentionsBotName = (message: string, botName: string): boolean => {
  const name = botName.toLocaleLowerCase("tr").replace(/[iı]/g, "[iı]");
  return new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`, "u").test(
    message.toLocaleLowerCase("tr"),
  );
};
