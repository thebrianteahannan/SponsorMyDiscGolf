import type { Tree } from "./holes";

export type NatureEntry = { name: string; latin: string; look: string; sound?: string; fact: string; local?: string };

const bird = (name: string, latin: string, look: string, sound: string, fact: string): NatureEntry => ({ name, latin, look, sound, fact });

/** Facts for each bird species id in fauna.ts. */
export const BIRD_GUIDE: Record<string, NatureEntry> = {
  cardinal: bird("Northern cardinal", "Cardinalis cardinalis", "Males are red all over, with a crest and a black mask around a thick orange-red bill. Females are tan with touches of red.", "Loud, clear whistles that slide and then speed up.", "Females sing too, which is uncommon among North American songbirds."),
  jay: bird("Blue jay", "Cyanocitta cristata", "Blue above and pale below, with a crest, a black necklace, and white marks on the wings and tail.", "A harsh, ringing “jay, jay.” It can also copy the calls of hawks.", "The feathers have no blue pigment. Their structure scatters light so they look blue."),
  stellers: bird("Steller’s jay", "Cyanocitta stelleri", "A sooty black head with a tall crest, and a deep blue body.", "A fast, scratchy “shack-shack-shack.”", "It is named after Georg Steller, the naturalist who recorded it in Alaska in 1741."),
  scrubjay: bird("California scrub-jay", "Aphelocoma californica", "Blue and gray with a white throat. Unlike a blue jay, it has no crest.", "Harsh, rising screeches.", "It buries acorns to eat later, and the ones it forgets can grow into oaks."),
  robin: bird("American robin", "Turdus migratorius", "Gray-brown back, dark head, yellow bill, and a brick-orange breast.", "A string of rich whistles that rise and fall, often written as “cheerily, cheer up.”", "A pair can raise up to three broods in one year."),
  eurobin: bird("European robin", "Erithacus rubecula", "Small and round, with a brown back and an orange-red face and breast.", "A thin, sweet song that trickles up and down.", "It sings through the winter, and sometimes at night near street lights."),
  blackbird: bird("Common blackbird", "Turdus merula", "Males are black with a yellow bill and a yellow eye ring. Females are brown.", "Slow, mellow, flute-like phrases, often at dusk.", "It is a thrush and a close relative of the American robin."),
  crow: bird("American crow", "Corvus brachyrhynchos", "All black, with a stout bill and a tail that fans out evenly in flight.", "The familiar “caw.”", "Young crows often stay with their parents and help raise the next chicks."),
  carrion: bird("Carrion crow", "Corvus corone", "All black, with a thick black bill. A rook looks similar but has a bare, pale face.", "A hoarse, rolling “kraa,” often repeated.", "Some in Japan have learned to put nuts on roads so that cars crack them open."),
  raven: bird("Common raven", "Corvus corax", "Bigger than a crow, with a heavier bill, a shaggy throat, and a wedge-shaped tail.", "Deep, throaty croaks.", "Ravens roll and even fly upside down, apparently for fun."),
  magpie: bird("Black-billed magpie", "Pica hudsonia", "Black and white with a blue-green shine. The tail is about half its total length.", "Harsh, rising calls and chatter.", "Its nest is a big dome of sticks that can take weeks to build."),
  eumagpie: bird("Eurasian magpie", "Pica pica", "Black and white with a blue-green shine and a long tail.", "A fast, dry rattle.", "In one study, magpies used a mirror to find a mark on their own feathers."),
  chickadee: bird("Black-capped chickadee", "Poecile atricapillus", "Tiny, with a black cap and bib, white cheeks, and a gray back.", "Its call says its name: “chick-a-dee-dee.” Extra “dee” notes warn of a greater threat.", "It hides seeds one at a time and can remember thousands of hiding spots."),
  mockingbird: bird("Northern mockingbird", "Mimus polyglottos", "Slim and gray, with a long tail and white wing patches that flash in flight.", "It repeats one phrase several times, then switches to another. Many are copied from other birds.", "A male may learn around 200 songs in his life."),
  goldfinch: bird("American goldfinch", "Spinus tristis", "Summer males are bright yellow with a black cap and black wings. In winter they turn a dull brown.", "A long, bubbly run of twitters.", "It nests in midsummer, later than most birds, when thistles and milkweed go to seed."),
  wren: bird("Cactus wren", "Campylorhynchus brunneicapillus", "Brown and speckled, with a bold white stripe over the eye and a spotted breast.", "A harsh, chugging song, like a car that won’t start.", "It is Arizona’s state bird and builds its nest among cactus spines for protection."),
  dove: bird("Mourning dove", "Zenaida macroura", "Slim and soft brown, with a small head and a long, pointed tail.", "A slow, sad coo that people often mistake for an owl.", "Its wings make a whistling sound when it takes off."),
  woodpigeon: bird("Common wood pigeon", "Columba palumbus", "Large and gray with a pink breast, white neck patches, and white bands on the wings.", "A husky coo of about five notes, repeated.", "Both parents feed their chicks “crop milk,” a rich food made in a pouch in the throat."),
  woodpecker: bird("Red-bellied woodpecker", "Melanerpes carolinus", "Black-and-white barred back. Males have a red cap, and females have red only on the back of the neck. The red on the belly is faint.", "Rolling “churr” calls and sharp, barking notes.", "Its barbed tongue can reach about two inches past the tip of its bill."),
  gswood: bird("Great spotted woodpecker", "Dendrocopos major", "Black and white, with big white shoulder patches and red under the tail.", "This is drumming, not singing. It strikes a branch many times a second to claim its territory.", "It wedges pine cones into cracks in bark to hold them while it picks out the seeds."),
  gull: bird("European herring gull", "Larus argentatus", "White with a pale gray back, black wingtips, and a red spot on its yellow bill.", "A loud run of wailing, laughing calls.", "Chicks peck the red spot on a parent’s bill to ask for food."),
  laughinggull: bird("Laughing gull", "Leucophaeus atricilla", "Dark gray wings, a dark red bill, and a black hood in summer. In winter the hood fades to a gray smudge.", "Loud, nasal notes that sound like laughter.", "Males and females usually build the nest together."),
  westgull: bird("Western gull", "Larus occidentalis", "White with a dark gray back, pink legs, and a red spot on its yellow bill.", "Loud, hoarse calls, often in a long series.", "It nests only along the Pacific coast, mostly on islands and rocks."),
  heron: bird("Great blue heron", "Ardea herodias", "Tall and blue-gray, with a dagger-like bill. It flies with its neck folded back.", "A deep, harsh croak.", "It weighs only about five or six pounds, helped by its hollow bones."),
  osprey: bird("Osprey", "Pandion haliaetus", "Brown above and white below, with a dark stripe through the eye. Its wings bend like an M in flight.", "A run of high, chirping whistles.", "One of its front toes can turn backward, which helps it grip slippery fish."),
  hawk: bird("Red-tailed hawk", "Buteo jamaicensis", "Broad, rounded wings. Adults have a rusty red tail.", "A long, hoarse scream that falls in pitch.", "Films often use this scream for bald eagles, whose real call is much weaker."),
  goose: bird("Canada goose", "Branta canadensis", "Brown body with a black head and neck and a white chin strap.", "Deep, loud honks.", "Flying in a V saves energy, because each bird gets lift from the wing ahead of it."),
  ibis: bird("White ibis", "Eudocimus albus", "White with black wingtips, pink-red legs and face, and a long bill that curves down.", "Short, nasal honks.", "It finds food by touch, probing mud and lawns. Chicks hatch with straight bills."),
  anhinga: bird("Anhinga", "Anhinga anhinga", "A long, snake-like neck, a sharp bill, silver marks on the wings, and a fan-shaped tail.", "Harsh, dry clicks and rattles.", "It swims with only its neck showing, which earned it the name “snakebird.”"),
  duck: bird("Mallard", "Anas platyrhynchos", "Males have a glossy green head, a white neck ring, a yellow bill, and a brown chest. Females are mottled brown with an orange-brown bill.", "The female’s loud quack. Males make a quieter rasping call.", "A mallard can take off almost straight up from the water."),
};

export type TreeKind = NonNullable<Tree["kind"]>;
export const treeKind = (tree: Tree): TreeKind => tree.kind ?? (tree.pine ? "pine" : "deciduous");

const TREES: Record<TreeKind, NatureEntry> = {
  deciduous: { name: "Broadleaf tree", latin: "Many species", look: "Wide, flat leaves and a rounded crown. Most lose their leaves in fall.", fact: "Fall yellows are in the leaf all summer. They show once the green chlorophyll breaks down." },
  pine: { name: "Pine", latin: "Pinus", look: "Evergreen, with cones and with needles that grow in small bundles.", fact: "Counting needles helps you name a pine. Many have two or three in a bundle, and white pines have five." },
  birch: { name: "Birch", latin: "Betula", look: "Pale bark with dark lines that often peels in papery strips, and small, toothed leaves.", fact: "Birch bark resists water and rot, so people have used it to make canoes and containers." },
  oak: { name: "Oak", latin: "Quercus", look: "A thick trunk, a broad crown, and acorns. Many oaks have lobed leaves.", fact: "An oak can take 20 years or more to grow its first acorns." },
  willow: { name: "Willow", latin: "Salix", look: "Long, narrow leaves. Weeping willows have branches that hang almost to the ground.", fact: "Willow bark contains salicin, a chemical related to aspirin." },
  overhanging: { name: "Overhanging tree", latin: "A shape, not a species", look: "A low, wide crown with branches that reach out over the ground.", fact: "Trees grow toward light, so one at the edge of an opening often has longer branches on the open side." },
};

/** Well-known local species, listed only where the hole's region is known. */
const LOCAL: Record<string, Partial<Record<TreeKind, string>>> = {
  florida: { deciduous: "red maple and sweetgum", pine: "slash pine and longleaf pine", oak: "live oak and laurel oak", willow: "Coastal Plain willow" },
  southeast: { deciduous: "red maple, sweetgum, and tulip tree", pine: "loblolly pine and shortleaf pine", birch: "river birch", oak: "white oak and southern red oak", willow: "black willow" },
  northeast: { deciduous: "sugar maple, red maple, and American beech", pine: "eastern white pine and pitch pine", birch: "paper birch and yellow birch", oak: "northern red oak and white oak", willow: "black willow" },
  midwest: { deciduous: "silver maple and hackberry", pine: "eastern white pine and red pine", birch: "paper birch and river birch", oak: "bur oak and northern red oak", willow: "black willow" },
  west: { deciduous: "quaking aspen and cottonwood", pine: "ponderosa pine and lodgepole pine", birch: "water birch", oak: "Gambel oak", willow: "peachleaf willow" },
  pacific: { deciduous: "bigleaf maple and red alder", pine: "ponderosa pine and shore pine", oak: "Oregon white oak and coast live oak" },
  desert: { deciduous: "Fremont cottonwood and Arizona sycamore", pine: "ponderosa pine and piñon pine", oak: "Gambel oak and Emory oak" },
  europe: { deciduous: "European beech, sycamore, and ash", pine: "Scots pine", birch: "silver birch and downy birch", oak: "English oak and sessile oak", willow: "white willow and crack willow" },
};

export function treeGuide(kind: TreeKind, region: string): NatureEntry {
  return { ...TREES[kind], local: LOCAL[region]?.[kind] };
}
