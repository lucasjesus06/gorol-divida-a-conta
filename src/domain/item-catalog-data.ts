/**
 * The items people most often put in an expense: the name written the standard way, an icon that stands for the
 * whole kind of thing (so one icon may serve several items) and other ways it is written or called.
 * Add to this list freely: the order does not matter, and the name is what the app writes.
 */
export type ItemCategory = "comida" | "bebida" | "mercado" | "casa" | "transporte" | "lazer" | "servicos" | "saude";

export type CatalogItem = { name: string; icon: string; category: ItemCategory; aliases?: string[] };

export const categoryLabels: Record<ItemCategory, string> = {
  comida: "Comida",
  bebida: "Bebida",
  mercado: "Mercado",
  casa: "Casa e obra",
  transporte: "Transporte",
  lazer: "Lazer",
  servicos: "Serviços",
  saude: "Saúde",
};

const comida = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "comida", aliases });
const bebida = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "bebida", aliases });
const mercado = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "mercado", aliases });
const casa = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "casa", aliases });
const transporte = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "transporte", aliases });
const lazer = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "lazer", aliases });
const servicos = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "servicos", aliases });
const saude = (name: string, icon: string, ...aliases: string[]): CatalogItem => ({ name, icon, category: "saude", aliases });

export const catalog: CatalogItem[] = [
  // Comida
  comida("Carne", "🥩", "carne bovina", "bife", "contrafilé", "contra-filé", "alcatra", "picanha", "maminha", "fraldinha", "costela", "acém"),
  comida("Linguiça", "🌭", "linguica", "salsicha", "linguiça toscana"),
  comida("Frango", "🍗", "coxa", "sobrecoxa", "asa de frango", "peito de frango", "galinha"),
  comida("Peixe", "🐟", "tilápia", "tilapia", "salmão", "salmao", "sardinha", "atum", "bacalhau"),
  comida("Camarão", "🍤", "camarao", "frutos do mar", "lula", "polvo"),
  comida("Porco", "🐖", "carne de porco", "bacon", "lombo", "pernil", "costelinha"),
  comida("Hambúrguer", "🍔", "hamburguer", "burger", "x-burger", "x-salada", "x-bacon"),
  comida("Pizza", "🍕", "pizza calabresa", "pizza de calabresa", "pizza margherita"),
  comida("Batata Frita", "🍟", "batata", "batatinha", "batatas", "batatas fritas", "fritas"),
  comida("Arroz", "🍚", "arroz branco", "arroz integral"),
  comida("Feijão", "🫘", "feijao", "feijoada"),
  comida("Macarrão", "🍝", "macarrao", "espaguete", "massa", "lasanha", "nhoque", "talharim"),
  comida("Salada", "🥗", "alface", "tomate", "folhas", "verdura", "legumes"),
  comida("Pão", "🍞", "pao", "pão francês", "pao frances", "pãozinho", "paozinho", "pão de forma", "baguete"),
  comida("Pão de Queijo", "🧀", "pao de queijo", "queijo"),
  comida("Sanduíche", "🥪", "sanduiche", "lanche", "misto quente", "misto-quente", "torrada"),
  comida("Salgado", "🥟", "salgadinho", "coxinha", "pastel", "empada", "esfiha", "quibe", "risole", "enroladinho"),
  comida("Petisco", "🍿", "porção", "porcao", "tira-gosto", "tira gosto", "aperitivo", "amendoim", "pipoca"),
  comida("Churrasco", "🍖", "espetinho", "espeto", "churrasqueira", "assado"),
  comida("Sushi", "🍣", "japonês", "japones", "temaki", "sashimi", "yakisoba"),
  comida("Marmita", "🍱", "almoço", "almoco", "prato feito", "pf", "refeição", "refeicao", "quentinha"),
  comida("Jantar", "🍽️", "janta", "restaurante", "rodízio", "rodizio"),
  comida("Café da Manhã", "🥐", "cafe da manha", "padaria", "croissant", "pão doce"),
  comida("Sobremesa", "🍰", "bolo", "torta", "pudim", "brigadeiro", "doce", "mousse", "brownie"),
  comida("Sorvete", "🍦", "açaí", "acai", "picolé", "picole", "gelato", "milk-shake", "milkshake"),
  comida("Chocolate", "🍫", "bombom", "barra de chocolate", "trufa"),
  comida("Ovo", "🥚", "ovos", "omelete"),
  comida("Fruta", "🍎", "frutas", "banana", "maçã", "maca", "laranja", "melancia", "uva", "abacaxi", "limão", "limao", "morango", "manga", "mamão", "mamao"),
  comida("Tapioca", "🫓", "crepe", "panqueca", "beiju", "cuscuz"),
  comida("Cachorro-Quente", "🌭", "hot dog", "hot-dog"),
  // Bebida
  bebida("Cerveja", "🍺", "breja", "chopp", "chope", "long neck", "latinha", "skol", "brahma", "heineken", "antarctica", "itaipava"),
  bebida("Vinho", "🍷", "espumante", "champanhe", "prosecco", "taça de vinho"),
  bebida("Destilado", "🥃", "whisky", "uísque", "uisque", "vodka", "cachaça", "cachaca", "gin", "rum", "tequila", "conhaque", "licor", "pinga"),
  bebida("Drink", "🍹", "caipirinha", "caipiroska", "drinque", "coquetel", "mojito", "batida", "aperol", "gin tônica", "gin tonica"),
  bebida("Refrigerante", "🥤", "refri", "coca-cola", "coca cola", "guaraná", "guarana", "fanta", "sprite", "pepsi", "soda", "energético", "energetico"),
  bebida("Suco", "🧃", "suco de laranja", "suco natural", "limonada", "vitamina", "polpa"),
  bebida("Água", "💧", "agua", "água mineral", "agua mineral", "água com gás", "agua com gas", "garrafa de água", "galão de água", "galao de agua"),
  bebida("Água de Coco", "🥥", "agua de coco", "coco"),
  bebida("Café", "☕", "cafe", "cafezinho", "capuccino", "cappuccino", "expresso", "espresso", "cafeteria"),
  bebida("Chá", "🍵", "cha", "mate", "chá gelado", "cha gelado"),
  bebida("Gelo", "🧊", "gelo em cubos", "gelo em barra", "saco de gelo", "pedra de gelo"),
  // Mercado
  mercado("Mercado", "🛒", "supermercado", "compras", "feira", "hortifruti", "atacadão", "atacadao", "assaí", "assai", "sacolão", "sacolao", "açougue", "acougue"),
  mercado("Carvão", "🔥", "carvao", "lenha", "acendedor", "álcool de churrasco", "alcool de churrasco", "briquete"),
  mercado("Tempero", "🧂", "sal", "sal grosso", "pimenta", "molho", "azeite", "óleo", "oleo", "vinagre", "maionese", "ketchup", "mostarda", "farofa", "vinagrete"),
  mercado("Leite", "🥛", "leite integral", "leite condensado", "creme de leite", "iogurte", "manteiga", "margarina", "requeijão", "requeijao"),
  mercado("Açúcar", "🍬", "acucar", "adoçante", "adocante", "bala", "chiclete", "goma de mascar"),
  mercado("Descartáveis", "🥡", "descartaveis", "copo descartável", "copo descartavel", "prato descartável", "prato descartavel", "guardanapo", "talher descartável", "talher descartavel", "canudo", "papel toalha", "marmitex", "sacola", "saco de lixo", "papel alumínio", "papel aluminio", "filme plástico", "filme plastico"),
  mercado("Limpeza", "🧽", "detergente", "sabão", "sabao", "desinfetante", "água sanitária", "agua sanitaria", "esponja", "vassoura", "rodo", "pano de chão", "pano de chao", "produto de limpeza", "papel higiênico", "papel higienico"),
  mercado("Cigarro", "🚬", "cigarros", "isqueiro", "fumo", "narguilé", "narguile", "essência", "essencia", "vape"),
  mercado("Ração", "🐾", "racao", "pet shop", "petshop", "areia de gato", "veterinário", "veterinario"),
  mercado("Presente", "🎁", "presentes", "lembrancinha", "cartão", "cartao", "flores", "buquê", "buque", "embalagem de presente"),
  // Casa e obra
  casa("Aluguel", "🏠", "aluguel de casa", "condomínio", "condominio", "iptu", "financiamento"),
  casa("Conta de Luz", "💡", "luz", "energia", "energia elétrica", "energia eletrica", "enel", "cemig", "cpfl", "lâmpada", "lampada", "led"),
  casa("Conta de Água", "🚰", "conta de agua", "sabesp", "saneamento", "esgoto", "caixa d'água", "caixa d'agua"),
  casa("Internet", "📶", "wifi", "wi-fi", "fibra", "banda larga", "roteador", "modem", "tv a cabo", "streaming"),
  casa("Gás", "🔥", "gas", "botijão", "botijao", "botijão de gás", "botijao de gas", "gás de cozinha", "gas de cozinha", "glp"),
  casa("Cano PVC", "🔧", "cano", "canos", "tubo pvc", "tubulação", "tubulacao", "conexão", "conexao", "joelho", "registro", "torneira", "sifão", "sifao", "mangueira", "cola pvc", "veda rosca", "fita veda rosca", "encanador"),
  casa("Cimento", "🧱", "areia", "brita", "tijolo", "bloco", "argamassa", "reboco", "cal", "massa corrida", "concreto", "pedreiro", "cp-ii", "cp-iii", "laje", "vergalhão", "vergalhao", "ferro"),
  casa("Tinta", "🎨", "pincel", "rolo de pintura", "solvente", "thinner", "verniz", "massa acrílica", "massa acrilica", "lixa", "selador", "pintor", "fita crepe"),
  casa("Ferramenta", "🛠️", "ferramentas", "martelo", "chave de fenda", "chave inglesa", "alicate", "serra", "furadeira", "parafusadeira", "trena", "nível", "nivel", "broca", "prego", "parafuso", "bucha", "cadeado", "dobradiça", "dobradica"),
  casa("Elétrica", "🔌", "fio", "cabo", "tomada", "interruptor", "extensão", "extensao", "disjuntor", "adaptador", "pilha", "bateria", "benjamim", "régua de energia", "regua de energia", "eletricista", "fita isolante", "lâmpada led"),
  casa("Madeira", "🪵", "tábua", "tabua", "compensado", "mdf", "ripa", "sarrafo", "viga", "pallet", "palete", "marceneiro", "madeirite", "deck"),
  casa("Telha", "🏗️", "telhado", "calha", "forro", "gesso", "drywall", "piso", "porcelanato", "azulejo", "rejunte", "cerâmica", "ceramica", "material de construção", "material de construcao", "obra", "reforma", "pedreiro e servente", "servente"),
  casa("Móveis", "🛋️", "sofá", "sofa", "cama", "colchão", "colchao", "mesa", "cadeira", "armário", "armario", "estante", "guarda-roupa", "geladeira", "fogão", "fogao", "microondas", "micro-ondas", "ventilador", "ar-condicionado", "ar condicionado", "liquidificador", "panela", "eletrodoméstico", "eletrodomestico", "tv", "televisão", "televisao"),
  casa("Jardim", "🌱", "planta", "plantas", "vaso", "adubo", "terra", "grama", "jardineiro", "semente", "poda", "piscina", "cloro", "mangueira de jardim"),
  // Transporte
  transporte("Combustível", "⛽", "combustivel", "gasolina", "etanol", "álcool", "alcool", "diesel", "gnv", "posto", "abastecimento", "abastecer"),
  transporte("Uber", "🚗", "99", "táxi", "taxi", "corrida", "carro de aplicativo", "app de transporte", "cabify", "inDrive", "indrive"),
  transporte("Pedágio", "🛣️", "pedagio", "sem parar", "estrada", "rodovia", "balsa"),
  transporte("Estacionamento", "🅿️", "vaga", "zona azul", "manobrista", "valet", "garagem"),
  transporte("Ônibus", "🚌", "onibus", "passagem", "passagem de ônibus", "passagem de onibus", "busão", "busao", "rodoviária", "rodoviaria", "metrô", "metro", "trem", "bilhete único", "bilhete unico", "vlt"),
  transporte("Passagem Aérea", "✈️", "passagem aerea", "avião", "aviao", "voo", "vôo", "aeroporto", "bagagem", "milhas", "latam", "gol", "azul"),
  transporte("Hospedagem", "🏨", "hotel", "pousada", "airbnb", "hostel", "diária", "diaria", "resort", "chalé", "chale", "camping", "acampamento", "cabana", "aluguel de temporada"),
  transporte("Aluguel de Carro", "🚙", "locação de carro", "locacao de carro", "locadora", "van", "kombi", "aluguel de van", "aluguel de moto", "moto", "bicicleta", "patinete"),
  transporte("Oficina", "🔩", "mecânico", "mecanico", "conserto de carro", "pneu", "borracharia", "óleo do motor", "oleo do motor", "revisão", "revisao", "guincho", "lavagem", "lava jato", "lava-jato", "seguro do carro"),
  // Lazer
  lazer("Ingresso", "🎟️", "ingressos", "entrada", "bilhete", "show", "cinema", "teatro", "balada", "festa", "evento", "camarote", "pista", "stand-up", "ingresso de show", "couvert artístico", "couvert artistico", "cover"),
  lazer("Couvert", "🎶", "música ao vivo", "musica ao vivo", "dj", "banda", "samba", "pagode", "sertanejo", "karaokê", "karaoke"),
  lazer("Jogo", "🎮", "videogame", "game", "fliperama", "boliche", "sinuca", "bilhar", "baralho", "tabuleiro", "paintball", "laser tag", "escape room", "kart", "lan house", "cassino", "bingo", "aposta"),
  lazer("Esporte", "⚽", "futebol", "quadra", "aluguel de quadra", "campo", "society", "vôlei", "volei", "basquete", "tênis", "tenis", "bola", "academia", "treino", "corrida de rua", "inscrição", "inscricao", "ciclismo", "natação", "natacao", "surf", "trilha", "rapel"),
  lazer("Praia", "🏖️", "piscina pública", "clube", "parque", "aquário", "aquario", "zoológico", "zoologico", "passeio", "excursão", "excursao", "tour", "guia", "barco", "lancha", "passeio de barco", "buggy", "quadriciclo", "balão", "balao", "mergulho", "parque aquático", "parque aquatico"),
  lazer("Decoração", "🎈", "balões", "baloes", "enfeite", "bandeirinha", "painel", "confete", "luzes", "som", "caixa de som", "aluguel de som", "projetor", "telão", "telao", "microfone", "fantasia", "bolo de aniversário", "bolo de aniversario", "docinhos", "buffet", "salão de festas", "salao de festas", "aluguel de mesa", "aluguel de cadeira", "tenda"),
  lazer("Viagem", "🧳", "mala", "viagem", "roteiro", "seguro viagem", "passaporte", "visto", "câmbio", "cambio", "souvenir", "lembrança", "lembranca"),
  lazer("Foto", "📸", "fotógrafo", "fotografo", "fotos", "revelação", "revelacao", "filmagem", "drone", "câmera", "camera", "gopro", "impressão de fotos", "impressao de fotos"),
  // Serviços
  servicos("Diarista", "🧹", "faxina", "faxineira", "limpeza pós-evento", "limpeza pos-evento", "lavanderia", "tinturaria", "empregada", "passadeira"),
  servicos("Garçom", "🤵", "garcom", "gorjeta", "taxa de serviço", "taxa de servico", "10%", "serviço", "servico", "cozinheiro", "churrasqueiro", "bartender", "segurança", "seguranca", "recepção", "recepcao", "barman", "copeira", "monitor"),
  servicos("Frete", "🚚", "mudança", "mudanca", "carreto", "entrega", "motoboy", "delivery", "taxa de entrega", "correios", "sedex", "transportadora", "uber entrega", "ifood", "rappi"),
  servicos("Celular", "📱", "plano de celular", "recarga", "crédito", "credito", "chip", "assinatura", "netflix", "spotify", "disney", "hbo", "amazon prime", "youtube premium", "aplicativo", "app", "jogo no celular"),
  servicos("Impressão", "🖨️", "xerox", "cópia", "copia", "papelaria", "caderno", "caneta", "material escolar", "livro", "apostila", "curso", "aula", "mensalidade", "matrícula", "matricula", "faculdade", "escola", "uniforme"),
  servicos("Cabelo", "💈", "barbeiro", "barbearia", "salão", "salao", "corte de cabelo", "manicure", "pedicure", "unha", "depilação", "depilacao", "estética", "estetica", "maquiagem", "massagem", "spa", "tatuagem", "piercing"),
  servicos("Imposto", "🧾", "taxa", "multa", "imposto", "ipva", "licenciamento", "documento", "cartório", "cartorio", "certidão", "certidao", "tarifa", "juros", "anuidade", "seguro", "boleto", "fatura", "cartão de crédito", "cartao de credito", "empréstimo", "emprestimo", "parcela", "financiamento de carro"),
  servicos("Roupa", "👕", "camiseta", "camisa", "calça", "calca", "bermuda", "vestido", "sapato", "tênis de corrida", "chinelo", "sandália", "sandalia", "biquíni", "biquini", "sunga", "boné", "bone", "óculos", "oculos", "bolsa", "mochila", "meia", "cueca", "casaco", "jaqueta", "moletom", "loja de roupa", "shopping"),
  // Saúde
  saude("Farmácia", "💊", "farmacia", "remédio", "remedio", "medicamento", "analgésico", "analgesico", "vitamina c", "protetor solar", "repelente", "band-aid", "curativo", "pomada", "xarope", "antialérgico", "antialergico", "dipirona", "paracetamol", "ibuprofeno", "absorvente", "preservativo", "camisinha", "shampoo", "sabonete", "desodorante", "pasta de dente", "escova de dente", "hidratante"),
  saude("Consulta", "🩺", "médico", "medico", "dentista", "exame", "plano de saúde", "plano de saude", "hospital", "pronto-socorro", "pronto socorro", "psicólogo", "psicologo", "fisioterapia", "terapia", "vacina", "consultório", "consultorio", "ambulância", "ambulancia", "óculos de grau", "oculos de grau", "lente de contato"),
];
