export const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export const DEFAULT_TOPICS = [
  "Nome",
  "Animal",
  "CEP",
  "Cor",
  "Fruta",
  "Objeto",
  "Profissao",
  "Comida",
  "Carro",
  "Filme"
];

export const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="#073391"/>
      <circle cx="50" cy="38" r="18" fill="#ffffff"/>
      <path d="M20 88c0-16 14-26 30-26s30 10 30 26" fill="#ffffff"/>
    </svg>`
  );

export const BOT_AVATAR =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
      <rect width="100" height="100" fill="#0a0a0c"/>
      <rect x="22" y="28" width="56" height="44" rx="10" fill="#ffd600" stroke="#ffffff" stroke-width="4"/>
      <circle cx="38" cy="48" r="6" fill="#0a0a0c"/>
      <circle cx="62" cy="48" r="6" fill="#0a0a0c"/>
      <rect x="36" y="60" width="28" height="5" rx="2" fill="#0a0a0c"/>
    </svg>`
  );

const WORDS_DB = {
  Nome: {
    A: ["Amanda", "Arthur", "Alice"], B: ["Bruno", "Beatriz", "Breno"], C: ["Camila", "Carlos", "Caio"],
    D: ["Daniel", "Diana", "Diego"], E: ["Eduardo", "Elena", "Enzo"], F: ["Fernanda", "Felipe", "Fabio"],
    G: ["Gabriel", "Giovanna", "Gustavo"], H: ["Helena", "Henrique", "Hugo"], I: ["Isabela", "Igor", "Iago"],
    J: ["Joao", "Julia", "Jorge"], K: ["Karina", "Kaio", "Kevin"], L: ["Lucas", "Larissa", "Laura"],
    M: ["Mariana", "Mateus", "Marcos"], N: ["Natalia", "Nicolas", "Nina"], O: ["Otavio", "Olivia", "Oscar"],
    P: ["Pedro", "Paula", "Paulo"], Q: ["Quiteria", "Quezia", "Quirino"], R: ["Rafael", "Renata", "Rodrigo"],
    S: ["Sofia", "Samuel", "Sara"], T: ["Thiago", "Tatiana", "Tomas"], U: ["Ulisses", "Ursula", "Uriel"],
    V: ["Vitoria", "Vinicius", "Vitor"], W: ["Wagner", "Wesley", "William"], X: ["Xuxa", "Xavier", "Ximena"],
    Y: ["Yasmin", "Yuri", "Yago"], Z: ["Zuleica", "Zeca", "Zoe"]
  },
  Animal: {
    A: ["Arara", "Anta", "Abelha"], B: ["Baleia", "Bode", "Borboleta"], C: ["Cachorro", "Cavalo", "Camelo"],
    D: ["Dromedario", "Dinossauro", "Doninha"], E: ["Elefante", "Ema", "Esquilo"], F: ["Foca", "Falcao", "Formiga"],
    G: ["Gato", "Girafa", "Gaviao"], H: ["Hipopotamo", "Hiena", "Hamster"], I: ["Iguana", "Impala", "Ibis"],
    J: ["Jacare", "Jaguar", "Jabuti"], K: ["Kiwi", "Kudu", "Koala"], L: ["Leao", "Lobo", "Lagarto"],
    M: ["Macaco", "Morcego", "Mula"], N: ["Naja", "Narval", "Nambu"], O: ["Onca", "Ovelha", "Ornitorrinco"],
    P: ["Pato", "Pantera", "Papagaio"], Q: ["Quati", "Quero-quero", "Quokka"], R: ["Rato", "Rinoceronte", "Raposa"],
    S: ["Sapo", "Sardinha", "Suricato"], T: ["Tigre", "Tartaruga", "Tucano"], U: ["Urso", "Urubu", "Urutu"],
    V: ["Vaca", "Veado", "Vespa"], W: ["Wombat", "Wallaby"], X: ["Xexeu", "Xareu"],
    Y: ["Yak", "Yorkshire"], Z: ["Zebra", "Zangao"]
  },
  CEP: {
    A: ["Aracaju", "Amazonas", "Angola"], B: ["Bahia", "Brasilia", "Belgica"], C: ["Curitiba", "Canada", "Ceara"],
    D: ["Dinamarca", "Diadema", "Dubai"], E: ["Espanha", "Equador", "Espirito Santo"], F: ["Fortaleza", "Franca", "Florianopolis"],
    G: ["Goiania", "Grecia", "Guarulhos"], H: ["Holanda", "Honduras", "Haiti"], I: ["Italia", "India", "Itu"],
    J: ["Japao", "Joinville", "Jamaica"], K: ["Kwait", "Kenya", "Kiev"], L: ["Londres", "Lima", "Lisboa"],
    M: ["Manaus", "Mexico", "Maceio"], N: ["Natal", "Noruega", "Niteroi"], O: ["Osasco", "Ouro Preto", "Oslo"],
    P: ["Portugal", "Paris", "Palmas"], Q: ["Quito", "Qatar", "Quixada"], R: ["Recife", "Roma", "Russia"],
    S: ["Salvador", "Santos", "Suica"], T: ["Toquio", "Teresina", "Turquia"], U: ["Uruguai", "Uberaba", "Ubatuba"],
    V: ["Vitoria", "Veneza", "Valenca"], W: ["Washington", "Warsaw"], X: ["Xique-Xique", "Xangai"],
    Y: ["Yemen", "Yokohama"], Z: ["Zurique", "Zambia"]
  },
  Cor: {
    A: ["Azul", "Amarelo", "Anil"], B: ["Branco", "Bege", "Bordo"], C: ["Cinza", "Ciano", "Caramelo"],
    D: ["Dourado", "Damasco"], E: ["Esmeralda", "Escarlate"], F: ["Fucsia", "Fume"],
    G: ["Gelo", "Grafite"], H: ["Hortela"], I: ["Indigo"],
    J: ["Jade", "Jambo"], K: ["Khaki"], L: ["Laranja", "Lilas"],
    M: ["Marrom", "Magenta", "Mostarda"], N: ["Nude", "Neon"], O: ["Ouro", "Ocre"],
    P: ["Preto", "Prata", "Purpura"], Q: ["Quartzo"], R: ["Roxo", "Rosa"],
    S: ["Salmao", "Sepia"], T: ["Turquesa", "Terracota"], U: ["Uva", "Ultramar"],
    V: ["Verde", "Vermelho", "Violeta"], W: ["Wenge"], X: ["Xadrez"],
    Y: ["Yellow"], Z: ["Zarcão"]
  },
  Fruta: {
    A: ["Abacaxi", "Amora", "Abacate"], B: ["Banana", "Bacuri", "Bergamota"], C: ["Caju", "Cereja", "Coco"],
    D: ["Damasco", "Duriao"], E: ["Embauba"], F: ["Framboesa", "Figo"],
    G: ["Goiaba", "Graviola", "Groselha"], H: ["Heisteria"], I: ["Inga"],
    J: ["Jaca", "Jabuticaba", "Jambo"], K: ["Kiwi", "Kinkan"], L: ["Laranja", "Limao", "Lichia"],
    M: ["Manga", "Melancia", "Morango"], N: ["Nectarina", "Nespera"], O: ["Oiti"],
    P: ["Pera", "Pessego", "Pitanga"], Q: ["Quina"], R: ["Roma", "Rambotao"],
    S: ["Siriguela", "Sapoti"], T: ["Tangerina", "Tamarindo", "Tomate"], U: ["Uva", "Umbu"],
    V: ["Vergamota"], W: ["Wampi"], X: ["Xixa"],
    Y: ["Yuzu"], Z: ["Zimbro"]
  },
  Objeto: {
    A: ["Anel", "Apito", "Armario"], B: ["Bola", "Balde", "Borracha"], C: ["Cadeira", "Caneta", "Copo"],
    D: ["Dado", "Dicionario", "Disco"], E: ["Escova", "Espelho", "Espada"], F: ["Faca", "Fone", "Fogao"],
    G: ["Garfo", "Garrafa", "Gaveta"], H: ["Harpa", "Helice"], I: ["Ima", "Isqueiro"],
    J: ["Janela", "Jarra", "Jornal"], K: ["Kart", "Kit"], L: ["Lapis", "Livro", "Lanterna"],
    M: ["Mesa", "Martelo", "Mochila"], N: ["Navalha", "Navio"], O: ["Oculos", "Ouro"],
    P: ["Prato", "Pente", "Panela"], Q: ["Quadro", "Quebra-cabeca"], R: ["Relogio", "Radio", "Regua"],
    S: ["Sapato", "Sofa", "Sino"], T: ["Teclado", "Tesoura", "Tapete"], U: ["Urna", "Umidificador"],
    V: ["Vaso", "Vela", "Violao"], W: ["Webcam", "Walkie-talkie"], X: ["Xicara", "Xilofone"],
    Y: ["Yoyo"], Z: ["Ziper"]
  },
  Profissao: {
    A: ["Advogado", "Arquiteto", "Ator"], B: ["Bombeiro", "Biologo", "Barbeiro"], C: ["Cozinheiro", "Cantor", "Carpinteiro"],
    D: ["Dentista", "Designer", "Diretor"], E: ["Engenheiro", "Enfermeiro", "Escritor"], F: ["Farmaceutico", "Fotografo", "Fisico"],
    G: ["Garcom", "Geografo", "Gerente"], H: ["Historiador"], I: ["Ilustrador", "Inspetor"],
    J: ["Jornalista", "Juiz", "Jardineiro"], K: ["Kinesiologo"], L: ["Locutor", "Lavrador"],
    M: ["Medico", "Mecanico", "Motorista"], N: ["Nutricionista", "Navegador"], O: ["Oftalmologista", "Operador"],
    P: ["Professor", "Pedreiro", "Piloto"], Q: ["Quimico"], R: ["Reporter", "Recepcionista"],
    S: ["Soldado", "Secretario", "Sapateiro"], T: ["Taxista", "Tradutor", "Tecnico"], U: ["Urologista", "Urbanista"],
    V: ["Veterinario", "Vendedor"], W: ["Webdesigner"], X: ["Xilografo"],
    Y: ["Youtuber"], Z: ["Zelador", "Zoologo"]
  },
  Comida: {
    A: ["Arroz", "Almôndega", "Acaraie"], B: ["Bolo", "Bife", "Brigadeiro"], C: ["Coxinha", "Churrasco", "Cuscuz"],
    D: ["Doce", "Dobradinha"], E: ["Empada", "Esfiha"], F: ["Feijoada", "Farofa", "Fritas"],
    G: ["Gnocchi", "Gelatina"], H: ["Hamburguer", "Hotdog"], I: ["Iogurte"],
    J: ["Jilo", "Joelho"], K: ["Kibe", "Ketchup"], L: ["Lasanha", "Leitao"],
    M: ["Macarrao", "Moqueca", "Mousse"], N: ["Nhoque", "Nuggets"], O: ["Omelete", "Ostra"],
    P: ["Pizza", "Pastel", "Pudim"], Q: ["Queijo", "Quindim"], R: ["Risoto", "Rocambole"],
    S: ["Sopa", "Sushi", "Salada"], T: ["Torta", "Tapioca", "Taco"], U: ["Uramaki"],
    V: ["Vatapa", "Vitamina"], W: ["Waffle"], X: ["X-burger", "Xis"],
    Y: ["Yakisoba"], Z: ["Zimbro"]
  },
  Carro: {
    A: ["Audi", "Astra", "Amarok"], B: ["BMW", "Brasilia", "Beetle"], C: ["Civic", "Corolla", "Celta"],
    D: ["Duster", "Dodge", "Doblo"], E: ["EcoSport", "Etios", "Elantra"], F: ["Fusca", "Ferrari", "Fiesta"],
    G: ["Gol", "Golf", "Grand Siena"], H: ["HB20", "Hilux", "Honda"], I: ["Impala", "I30"],
    J: ["Jeep", "Jetta", "Jaguar"], K: ["Ka", "Kicks", "Kombi"], L: ["Lamborghini", "Logan", "Lancer"],
    M: ["Mobi", "Mustang", "Monza"], N: ["Nissan", "Nivus"], O: ["Onix", "Opala", "Omega"],
    P: ["Palio", "Polo", "Porsche"], Q: ["Q3", "Quantum"], R: ["Renegade", "Ranger", "Renault"],
    S: ["Sandero", "Saveiro", "Spin"], T: ["Toro", "Tracker", "Tucson"], U: ["Uno", "Up"],
    V: ["Vectra", "Voyage", "Virtus"], W: ["Wrangler"], X: ["Xsara", "X1"],
    Y: ["Yaris"], Z: ["Zafira"]
  },
  Filme: {
    A: ["Avatar", "Aladdin", "Aquaman"], B: ["Batman", "Barbie", "Bambi"], C: ["Carros", "Coringa", "Click"],
    D: ["Duna", "Deadpool", "Dumbo"], E: ["Encanto", "Eternos"], F: ["Frozen", "Flash", "Fuga"],
    G: ["Gladiador", "Godzilla", "Grease"], H: ["Harry Potter", "Hulk", "Hercules"], I: ["Interestelar", "It", "Incriveis"],
    J: ["Jumanji", "John Wick", "Jaws"], K: ["Kong", "Karate Kid"], L: ["Luca", "Lobo de Wall Street"],
    M: ["Matrix", "Moana", "Mulan"], N: ["Narnia", "Nemo"], O: ["Oppenheimer", "Origem"],
    P: ["Parasita", "Pinocchio", "Panico"], Q: ["Quarto de Guerra"], R: ["Ratatouille", "Rocky", "Rambo"],
    S: ["Shrek", "Superman", "Sonic"], T: ["Titanic", "Toy Story", "Thor"], U: ["Up", "Ultimato"],
    V: ["Vingadores", "Venom", "Valente"], W: ["Wall-E", "Wolverine"], X: ["X-Men"],
    Y: ["Yesterday"], Z: ["Zootopia", "Zorro"]
  }
};

function normalizeTopicKey(topic) {
  const clean = topic.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  for (const key of Object.keys(WORDS_DB)) {
    const cleanKey = key.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (clean === cleanKey || clean.includes(cleanKey)) return key;
  }
  return null;
}

export function getBotWord(topic, letter, usedWords = []) {
  const L = (letter || "A").toUpperCase();
  const usedSet = new Set(usedWords.map((w) => w.trim().toLowerCase()));
  const matchedKey = normalizeTopicKey(topic);

  if (matchedKey && WORDS_DB[matchedKey][L]) {
    const candidates = WORDS_DB[matchedKey][L].filter((w) => !usedSet.has(w.toLowerCase()));
    if (candidates.length > 0) {
      return candidates[Math.floor(Math.random() * candidates.length)];
    }
  }

  // Fallback para topicos personalizados criados na sala
  const pool = [];
  for (const k of Object.keys(WORDS_DB)) {
    if (WORDS_DB[k][L]) pool.push(...WORDS_DB[k][L]);
  }
  const filtered = pool.filter((w) => !usedSet.has(w.toLowerCase()));
  if (filtered.length > 0) {
    return filtered[Math.floor(Math.random() * filtered.length)];
  }
  return `${L}${topic.slice(0, 3).toLowerCase()}`;
}