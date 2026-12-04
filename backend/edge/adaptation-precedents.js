import {topicKey} from './model.js';
import {hasWords} from './gipsy-model.js';

const webtoon='https://about.webtoon.com/press-release/67';
const crunchyroll='https://www.crunchyroll.com/news/latest/2020/2/25/crunchyroll-reveals-first-slate-of-crunchyroll-originals';

const series='Série avec acteurs';
const animation='Série d’animation';
const cinema='Long-métrage avec acteurs';
const precedent=(id,title,genres,angle,cues,adaptations,aliases=[])=>({id,title,genres,angle,cues,adaptations,aliases});

// Les genres sont des étiquettes éditoriales fondées sur les synopsis et les crédits des sources.
const precedents=[
  precedent('true-beauty','True Beauty',['Romance','Comédie'],
    'Une lycéenne cache son visage sans maquillage. Le secret fait avancer les relations et questionne le regard des autres.',
    ['école','lycée','image de soi','secret','identité','harcèlement','maquillage'],
    [{title:'True Beauty',format:series,url:webtoon},
     {title:'True Beauty',format:animation,url:'https://www.crunchyroll.com/id/news/features/2025/10/30/animated-webcomic-adaptations'}]),
  precedent('sweet-home','Sweet Home',['Horreur','Thriller','Fantastique'],
    'Un immeuble assiégé concentre le récit sur des survivants et leurs choix face aux métamorphoses.',
    ['immeuble','enfermement','survie','monstres','mutation','apocalypse'],
    [{title:'Sweet Home',format:series,url:webtoon}]),
  precedent('hellbound','Hellbound',['Horreur','Thriller','Fantastique','Drame'],
    'Des condamnations surnaturelles créent un danger récurrent et alimentent un conflit de société autour d’une secte.',
    ['secte','surnaturel','croyance','religion','enquête','condamnation'],
    [{title:'Hellbound',format:series,url:'https://about.netflix.com/en/news/netflix-confirms-new-korean-original-series-hellbound-partnering-with-train-to-busan-director-yeon-sang-ho'}],['Hell','Jiok']),
  precedent('all-of-us-are-dead','All of Us Are Dead',['Horreur','Action','Thriller'],
    'Le cadre scolaire canalise la survie d’un groupe face à une épidémie zombie.',
    ['école','lycée','zombie','épidémie','survie','enfermement'],
    [{title:'All of Us Are Dead',format:series,url:'https://about.netflix.com/en/news/netflix-introduces-new-original-series-all-of-us-are-dead-based-on-popular-korean-webtoon'}],['Now at Our School']),
  precedent('weak-hero','Weak Hero',['Action','Drame'],
    'Les violences au lycée structurent les conflits. Le protagoniste compense son désavantage physique par la stratégie.',
    ['école','lycée','harcèlement','violence','amitié','stratégie'],
    [{title:'Weak Hero',format:series,url:'https://m.webtoons.com/id/action/weak-hero/list?title_no=1585'}],['Weak Hero Class 1','Weak Hero Class 2']),
  precedent('killer-paradox','A Killer Paradox',['Thriller','Policier'],
    'Le duel entre un justicier et l’inspecteur qui le poursuit fournit un moteur de polar.',
    ['enquête','policier','justicier','meurtre','tueur','inspecteur'],
    [{title:'A Killer Paradox',format:series,url:'https://www.netflix.com/tudum/articles/short-kdramas'}]),
  precedent('mask-girl','Mask Girl',['Thriller','Drame'],
    'La double identité d’une streameuse et les conséquences de ses actes structurent le thriller.',
    ['identité','secret','masque','stream','célébrité','meurtre','image de soi'],
    [{title:'Mask Girl',format:series,url:'https://www.netflix.com/tudum/articles/mask-girl-release-date-news'}]),
  precedent('the-8-show','Money Game et Pie Game',['Thriller','Drame'],
    'Un jeu d’argent dans un espace fermé met en scène des règles, une hiérarchie et des rapports de pouvoir.',
    ['jeu','argent','huis clos','survie','règles','inégalités'],
    [{title:'The 8 Show',format:series,url:'https://about.netflix.com/en/news/the-8-show-da-launch-asset'}],['Money Game','Pie Game']),
  precedent('marry-my-husband','Marry My Husband',['Romance','Drame','Fantastique'],
    'Une seconde chance modifie les relations et rend possible une revanche. Le récit est passé du roman web au webtoon puis à l’écran.',
    ['seconde chance','réincarnation','passé','vengeance','trahison','mariage'],
    [{title:'Marry My Husband',format:series,url:'https://ir.webtoon.com/static-files/bc7389ad-4a55-4e4a-8ff9-8cc0efadde8d#page=180'}]),
  precedent('annarasumanara','Annarasumanara',['Fantastique','Drame'],
    'Le lien entre une jeune fille et un magicien porte un récit de passage à l’âge adulte. L’écran mobilise aussi la musique.',
    ['magie','école','lycée','initiation','adolescence','musique','magicien'],
    [{title:'The Sound of Magic',format:series,url:'https://about.netflix.com/en/news/the-sound-of-magic-confirmed-with-ji-chang-wook-choi-sung-eun-and-hwang-in'}],['The Sound of Magic: Annarasumanara']),
  precedent('yumis-cells','Yumi’s Cells',['Tranche de vie','Romance','Comédie'],
    'Les émotions quotidiennes de Yumi deviennent des personnages grâce à ses cellules, ce qui donne une forme visible à ses hésitations.',
    ['émotions','cellules','quotidien','relation','travail','intériorité'],
    [{title:'Yumi’s Cells',format:series,url:'https://usw.webtoons.com/en/slice-of-life/yumi-cell/list?title_no=478'}]),
  precedent('nevertheless','Nevertheless',['Romance','Drame'],
    'Deux étudiants en art construisent une relation autour d’attentes opposées sur l’amour et l’engagement.',
    ['campus','université','étudiant','art','relation','engagement'],
    [{title:'Nevertheless',format:series,url:'https://www.netflix.com/title/81435649?fromWatch=true'}]),
  precedent('tomorrow','Tomorrow',['Drame','Fantastique'],
    'Une équipe de l’au-delà intervient dans des situations de crise. Le format permet de suivre différents personnages à chaque mission.',
    ['au delà','mort','faucheuse','mission','équipe','société','crise'],
    [{title:'Tomorrow',format:series,url:'https://www.webtoons.com/en/drama/tomorrow/list?page=1&title_no=3913'}]),
  precedent('deaths-game','Death’s Game',['Drame','Fantastique','Thriller'],
    'Le protagoniste revit plusieurs existences. Le changement de corps renouvelle les situations tout en maintenant un même enjeu dramatique.',
    ['mort','réincarnation','corps','survie','jeu','seconde chance'],
    [{title:'Death’s Game',format:series,url:'https://studioncorp.com/ko/work'}]),
  precedent('see-you-19th','See You in My 19th Life',['Romance','Fantastique','Drame'],
    'Les souvenirs de vies passées permettent de reprendre une relation interrompue et de relier plusieurs périodes du récit.',
    ['réincarnation','avenir','seconde chance','passé','vies','amour','relation'],
    [{title:'See You in My 19th Life',format:series,url:'https://www.netflix.com/tudum/articles/best-adult-romantic-k-dramas-netflix-twenty-five-twenty-one'}],
    ['J’irai te voir dans ma prochaine vie']),
  precedent('doona','The Girl Downstairs',['Romance','Drame','Tranche de vie'],
    'Une ancienne chanteuse et un étudiant se rapprochent. L’écart entre leur quotidien et la célébrité nourrit la relation.',
    ['étudiant','campus','star','chanteuse','célébrité','relation','voisin'],
    [{title:'Doona!',format:series,url:'https://m.webtoons.com/en/romance/the-girl-downstairs/list?title_no=1809&webtoon-platform-redirect=true'}]),
  precedent('raeliana','Why Raeliana Ended Up at the Duke’s Mansion',['Fantasy','Romance'],
    'Une héroïne réincarnée dans un roman conclut une alliance pour éviter le meurtre qui l’attend.',
    ['réincarnation','roman','alliance','cour','mariage','complot'],
    [{title:'Why Raeliana Ended Up at the Duke’s Mansion',format:animation,url:'https://www.crunchyroll.com/news/latest/2023/4/12/why-raeliana-ended-up-at-the-dukes-mansion-anime-opens-the-book-on-creditless-opening-and-ending'}]),
  precedent('doctor-elise','Doctor Elise: The Royal Lady with the Lamp',['Fantasy','Drame'],
    'Une chirurgienne retrouve un monde qu’elle connaît et utilise les compétences acquises dans une autre vie.',
    ['seconde chance','réincarnation','médecine','chirurgie','palais','cour'],
    [{title:'Doctor Elise: The Royal Lady with the Lamp',format:animation,url:'https://www.crunchyroll.com/series/GVDHX853V/doctor-elise-the-royal-lady-with-the-lamp'}]),
  precedent('solo-leveling','Solo Leveling',['Fantasy','Action','Aventure'],
    'Des donjons, des combats répétés et une progression de puissance rythment l’action dans un monde à effets fréquents.',
    ['donjon','donjons','monstres','système','progression','chasseur','niveaux'],
    [{title:'Solo Leveling',format:animation,url:'https://www.crunchyroll.com/news/features/2024/1/5/solo-leveling-anime-tokyo-premiere'}]),
  precedent('tower-of-god','Tower of God',['Fantasy','Action','Aventure'],
    'Les épreuves successives d’une tour fournissent des arcs et des règles pour un monde imaginaire récurrent.',
    ['épreuves','tour','quête','progression','règles','compagnons'],
    [{title:'Tower of God',format:animation,url:crunchyroll}]),
  precedent('god-of-high-school','The God of High School',['Action','Fantasy'],
    'Un tournoi d’arts martiaux et des pouvoirs surnaturels donnent une structure de combats par étapes.',
    ['tournoi','arts martiaux','compétition','combats','pouvoirs'],
    [{title:'The God of High School',format:animation,url:crunchyroll}]),
  precedent('noblesse','Noblesse',['Action','Fantastique'],
    'Un être surnaturel tente de vivre dans le monde moderne, où une organisation menace son entourage.',
    ['école','pouvoirs','organisation','immortel','vampire','secret'],
    [{title:'Noblesse',format:animation,url:crunchyroll}]),
  precedent('lookism','Lookism',['Drame','Fantastique'],
    'Le protagoniste vit dans deux corps et le contraste entre leurs traitements porte le propos social.',
    ['école','lycée','harcèlement','identité','image de soi','corps','discrimination'],
    [{title:'Lookism',format:animation,url:'https://media.netflix.com/en/only-on-netflix/81177634'}]),
  precedent('magical-princess','The Fated Magical Princess: Who Made Me a Princess',['Fantasy','Fantastique','Drame'],
    'Une princesse se retrouve au cœur de relations familiales et d’intrigues de cour dans un univers magique.',
    ['cour','royaume','princesse','palais','réincarnation','héritage','famille'],
    [{title:'The Fated Magical Princess: Who Made Me a Princess',format:animation,url:'https://www.crunchyroll.com/series/GT00364694'}],['Who Made Me a Princess']),
  precedent('lets-play','Let’s Play',['Romance','Comédie','Tranche de vie'],
    'La vie d’une développeuse de jeux et ses relations avec son entourage ancrent le récit dans le quotidien.',
    ['jeu vidéo','jeux vidéo','stream','voisin','quotidien','amitié','créatrice'],
    [{title:'Let’s Play',format:animation,url:'https://www.crunchyroll.com/series/GEXH3W2N9/lets-play'}]),
  precedent('along-with-the-gods','Along With the Gods',['Fantasy','Fantastique','Aventure'],
    'Des épreuves dans l’au-delà portent un récit mythologique et demandent des mondes visuels récurrents.',
    ['au delà','mort','mythologie','épreuves','jugement','réincarnation'],
    [{title:'Along With the Gods : Les Deux Mondes',format:cinema,url:'https://www.koreanfilm.or.kr/eng/news/news.jsp?blbdComCd=601006&mode=VIEW&seq=5057'},
     {title:'Along With the Gods : Les 49 Derniers Jours',format:cinema,url:'https://www.koreanfilm.or.kr/eng/news/news.jsp?blbdComCd=601006&mode=VIEW&seq=5057'}]),
  precedent('concrete-utopia','Pleasant Outcast',['Thriller','Drame'],
    'Un immeuble resté debout après un séisme devient le lieu d’un conflit moral et de survie.',
    ['séisme','catastrophe','immeuble','survie','enfermement','voisins','exclusion'],
    [{title:'Concrete Utopia',format:cinema,url:'https://www.koreanfilm.or.kr/eng/news/ko_pick.jsp?blbdComCd=601029&mode=VIEW&seq=58'}],['Pleasant Bullying']),
  precedent('moral-sense','Moral Sense',['Comédie','Romance'],
    'Une découverte au travail lance une relation intime aux règles définies et construit une comédie romantique adulte.',
    ['travail','bureau','contrat','collègues','relation','intimité'],
    [{title:'L’Amour en laisse',format:cinema,url:'https://www.netflix.com/tudum/articles/korean-movies'}],['Love and Leashes']),
  precedent('my-daughter-is-a-zombie','My Daughter Is a Zombie',['Comédie','Drame','Horreur'],
    'Un père tente de protéger sa fille infectée. La prémisse fantastique sert en priorité le lien familial.',
    ['zombie','famille','parent','fille','épidémie','infection'],
    [{title:'My Daughter Is a Zombie',format:cinema,url:'https://www.koreanfilm.or.kr/eng/news/news.jsp?mode=VIEW&seq=6292'}]),
  precedent('omniscient-reader','Omniscient Reader’s Viewpoint',['Fantasy','Action','Aventure'],
    'Le lecteur d’un roman doit survivre lorsque les scénarios du livre se réalisent. La connaissance de l’histoire devient son avantage.',
    ['survie','scénarios','jeu','monstres','apocalypse','roman','règles'],
    [{title:'Lecteur omniscient',format:cinema,url:'https://www.koreanfilm.or.kr/eng/news/news.jsp?blbdComCd=601006&mode=VIEW&pageRowSize=10&seq=6272'}],
    ['Omniscient Reader','Omniscient Reader: The Prophet'])
];

const aliases={
  actionaventure:'Action',comedieromantique:'Romance',romcom:'Romance',romancefantasy:'Fantasy',
  heroicfantasy:'Fantasy',darkfantasy:'Fantasy',surnaturel:'Fantastique',comediedramatique:'Comédie'
};

export function precedentsFor(work) {
  if(!work.synopsis?.trim())return [];
  const genre=aliases[topicKey(work.genre)]||work.genre;
  const title=topicKey(work.title);
  const description=[work.subgenre,work.synopsis,work.keywords].filter(Boolean).join(' ');
  return precedents
    .filter(row=>row.genres.some(value=>topicKey(value)===topicKey(genre))
      && ![row.title,...row.aliases,...row.adaptations.map(item=>item.title)].some(value=>topicKey(value)===title))
    .map(({id,title,genres,angle,cues,adaptations})=>({
      id,title,genres,angle,adaptations,pointsCommuns:cues.filter(cue=>hasWords(description,cue))
    }))
    .sort((a,b)=>b.pointsCommuns.length-a.pointsCommuns.length||a.title.localeCompare(b.title,'fr'))
    .slice(0,6);
}
