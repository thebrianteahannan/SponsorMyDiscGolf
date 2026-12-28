import type { SponsorshipInterest } from "@/lib/types";

export const BRAND_ITEMS = ["discs", "discbags", "towels", "sandbags", "retrievers", "shoes", "shirts", "shorts", "skirts", "pants", "socks", "minis"] as const satisfies readonly SponsorshipInterest[];

export type BrandItem = (typeof BRAND_ITEMS)[number];
export type FavoriteBrandsByItem = Partial<Record<BrandItem, string[]>>;

export const BRANDS_BY_ITEM: Record<BrandItem, string[]> = {
  discs: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "RPM Discs", "Dynamic Discs", "Westside Discs",
    "Clash Discs", "Streamline Discs", "Thought Space Athletics", "Prodigy Disc", "Infinite Discs", "Mint Discs", "Elevation Disc Golf",
    "Disc Golf Association (DGA)", "Doomsday Discs", "Meridian Discs", "Gateway Disc Sports", "Lone Star Disc", "Trash Panda Disc Golf", "EV-7",
    "Yikun Discs", "Løft Discs", "Legacy Discs", "Millennium Golf Discs", "Prodiscus", "Above Ground Level (AGL)", "Viking Discs", "Climo Disc Golf",
    "Reptilian Disc Golf", "Full Turn Discs", "Lightning Discs", "Dino Discs", "Disctroyer", "Pound Disc Golf", "3DG", "3rd Coast Discs", "Aerobie",
    "Albatross Disc Golf", "Alfa Discs", "All 4 Frisbee", "Appalachian Mountain Discs", "AquaFlight Discs", "Arsenal Discs", "AstroDisc",
    "Ballisdisc", "Berg Sport", "Bernoulli", "Best Disc Golf Discs", "Black Zombie Disc Golf", "Blue Wave Products", "ChainLink Disc Golf",
    "Cheap Discs", "Cheengz/Hyperflite", "CHING Disc Golf", "Chumba Discs", "Circus Discs", "Climate Disc Golf", "ColorYourGame", "Cosmic Disc Golf",
    "Cotton Candy Disc Golf", "Crave Discs", "Crosslap Disc Golf Parks", "Crown Me", "Daredevil Discs", "Dead Discs", "Delta Mold", "Deuz Disc Golf",
    "DFX Discs", "Disc 4 Fun", "Disc Golf Avenue", "Disc Golf Dyers Guild", "Disc Golf UK", "Disc King", "Disc Monkey", "Discape Disc Golf",
    "Discgolf Design", "Discount Disc Golf", "DiscPro", "Disgo", "Divergent Discs", "Dolphin Papa", "Element Discs", "EMSCO Group", "Essential Discs",
    "Eurodisc", "Everywhere Disc Golf", "Evolvent Discs", "Exel Discs", "Favorite Discs", "Finish Line Discs", "Finuline", "Flight Forge Discs",
    "Flight Lab", "Flohtohn", "Fly Brous", "Fly Green", "FlyTec", "Forge Discs", "FotCot Discs", "Fourth Circle Discs", "Franklin Sports",
    "Galaxy Disc Golf", "Goeringer Discs", "Goliath Discs", "Good Tree Disc Golf", "Gorilla Performance Discs", "Goto Disc Golf", "Gram Discs",
    "Grassland Discs", "GT Discs", "Guru", "H13 Disc Golf", "Hero Disc", "HIAARO", "Hippo Sport", "Hobby Discs", "Hobbysport", "Hole19",
    "Hooligan Discs", "Hummingbird Flight Tech", "Hyzerbomb", "Independent Discs", "Ire Gear", "ITC-Discs", "Jester Disc Golf", "JITSA",
    "K9 Disc Golf", "Kalaxy Discs", "Kestrel Outdoors", "Kliffa Discs", "Kraken Discs", "Launch Disc Golf", "LB Sport Loisir", "Lightspeed Disc Golf",
    "Loop Discs", "Lucky Discs", "Momentum Discs", "Moqvist Discs", "National Perk Service", "Native Discs", "Negative", "Neptune Discs",
    "Newb SimHouse Custom Discs", "Nice Discs", "Niced Nation", "Nordisc", "Northstar Discs", "Obsidian Discs", "Ocean Discs", "ODDGRIP",
    "Osuma Disc", "OZDG", "Ozone Discs", "Paradigm Disc Golf", "Parked", "Phoenix Discs", "Pie Pan Discs", "Plastic Addicts", "Precision Flytes",
    "Premier Discs", "PrintPractical", "ProjBlk", "ProtoFlyte", "Prysm Discs", "Remix Disc Golf", "RIPR", "Rogue Iron", "Sacred Discs",
    "SaddleBack Discs", "Sān Qiān Pū", "Sci-Fly Discs", "Sector", "Shaman Disc Golf", "Six Sided Discs", "Skyquest Discs", "Sportme", "STM Disc Golf",
    "Stokely Discs", "Storm Disc Golf", "Supersonic Discs", "Swiftflyte", "Taito Frisbeegolf", "Tefat", "Terminal Velocity Discs", "Throwild",
    "Tokyo Discs", "Tomahawk Specialty Discs", "Torch Discs", "TOSY", "True Par Disc Golf", "Universal Play Disc Golf", "Vibram Disc Golf",
    "Visionary Disc Golf", "Wham-O", "Wild Discs", "Windward Discs", "Wing It Disc Golf", "Wingman Discs", "Wulfram", "X-UFO", "XCOM Discs",
    "Yeet Street Discs", "Zing", "Circle 1 Disc", "Dark Ace Disc Golf", "1080 Disc Golf", "ABC Discs", "Andromeda M31 Discs", "Compound Discs",
    "Deity Discs", "Destiny Discs", "DiscWing", "DKG Disc Sports", "DMI Sports", "Fly High Discs", "Hero Leports", "Las Aves Disc Golf",
    "oofta & oofda family disc farm", "Orbital Discs", "Pacific Cycle", "Plastic Paradise", "Quest Applied Technologies", "Rip Disc Golf",
    "Salient Discs", "Skyiron", "Snap Discsports", "Synergy Discs", "Tobu Discs", "Tornado Throw", "UB Disc Golf - Hand Candy",
  ],
  discbags: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "RPM Discs", "Dynamic Discs", "Westside Discs",
    "Streamline Discs", "Prodigy Disc", "Doomsday Discs", "Lone Star Disc", "Legacy Discs", "Millennium Golf Discs", "Prodiscus", "Viking Discs",
    "Climo Disc Golf", "Grip Equipment", "Upper Park Disc Golf", "Pound Disc Golf", "Squatch Disc Golf", "ZUCA", "Handeye Supply Co", "Fade Gear",
    "Alfa Discs", "Daredevil Discs", "Fly Green", "Hero Disc", "Kestrel Outdoors", "ProjBlk", "Rogue Iron", "Carbella Designs", "Dark Ace Disc Golf",
    "Discology", "Fossa Disc Golf", "Gorilla Boy Sports", "Mitten Bags", "Ridge Roller Customs", "VooDoo Disc Golf",
  ],
  towels: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "Dynamic Discs", "Westside Discs",
    "Streamline Discs", "Mint Discs", "Doomsday Discs", "Gateway Disc Sports", "Legacy Discs", "Millennium Golf Discs", "Above Ground Level (AGL)",
    "Handeye Supply Co", "H13 Disc Golf", "ProjBlk", "Rogue Iron", "True Par Disc Golf", "Circle 1 Disc", "Festi Daze", "FlighTowel",
    "Fossa Disc Golf", "Huk Lab", "NSH Custom", "The G.O.A.T Towel",
  ],
  sandbags: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "Dynamic Discs", "Westside Discs",
    "Streamline Discs", "Prodigy Disc", "Mint Discs", "Doomsday Discs", "Gateway Disc Sports", "Handeye Supply Co", "Hooligan Discs",
    "True Par Disc Golf", "Circle 1 Disc", "DryV Bagz", "Mitten Bags", "Whale Sacs", "Tacky Sak",
  ],
  retrievers: [
    "Innova", "Discraft", "Dynamic Discs", "MVP Disc Sports", "Discmania", "Latitude 64", "Prodigy Disc", "Disc Golf Association (DGA)",
    "Kwik-Stik", "Golden Retriever",
  ],
  shoes: [
    "IDIO Sports", "Skyzer", "Salomon", "Merrell", "Keen", "Nike", "Adidas", "New Balance", "Vans",
  ],
  shirts: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "RPM Discs", "Dynamic Discs", "Westside Discs",
    "Clash Discs", "Streamline Discs", "Thought Space Athletics", "Prodigy Disc", "Mint Discs", "Doomsday Discs", "Gateway Disc Sports",
    "Lone Star Disc", "Trash Panda Disc Golf", "Above Ground Level (AGL)", "Climo Disc Golf", "Reptilian Disc Golf", "Upper Park Disc Golf",
    "Pound Disc Golf", "Squatch Disc Golf", "Handeye Supply Co", "Flight Lab", "Fly Green", "Forge Discs", "Grassland Discs", "H13 Disc Golf",
    "Hero Disc", "Hooligan Discs", "Jester Disc Golf", "Lightspeed Disc Golf", "Native Discs", "Parked", "ProjBlk", "ProtoFlyte", "Circle 1 Disc",
    "Dark Ace Disc Golf", "DG Max Wax", "Disc Golf Pins", "Disc Or Die Apparel", "Discology", "Festi Daze", "Fossa Disc Golf", "Happy With Par",
    "IDIO Sports", "Wander Disc Golf", "Whale Sacs", "Good Bird Disc Golf Apparel", "Skyzer",
  ],
  shorts: [
    "Fly Green", "Good Bird Disc Golf Apparel", "DUDE Disc Golf",
  ],
  skirts: [
    "Above Ground Level (AGL)", "Good Bird Disc Golf Apparel", "Skyzer",
  ],
  pants: [
    "Doomsday Discs", "Gateway Disc Sports", "Fly Green", "ProjBlk", "Skyzer",
  ],
  socks: [
    "Discmania", "Latitude 64", "Dynamic Discs", "Prodigy Disc", "Above Ground Level (AGL)", "Reptilian Disc Golf", "Circle 1 Disc",
    "Fossa Disc Golf", "Tee Box Sox", "Wander Disc Golf", "DUDE Disc Golf", "SOCCO",
  ],
  minis: [
    "Innova", "Discraft", "Discmania", "Axiom Discs", "MVP Disc Sports", "Latitude 64", "Kastaplast", "Dynamic Discs", "Westside Discs",
    "Streamline Discs", "Prodigy Disc", "Mint Discs", "Elevation Disc Golf", "Doomsday Discs", "Meridian Discs", "Gateway Disc Sports",
    "Lone Star Disc", "Trash Panda Disc Golf", "Løft Discs", "Legacy Discs", "Millennium Golf Discs", "Above Ground Level (AGL)",
    "Reptilian Disc Golf", "Pound Disc Golf", "Handeye Supply Co", "ColorYourGame", "Disc Golf Avenue", "Forge Discs", "HIAARO", "Neptune Discs",
    "Nice Discs", "Pie Pan Discs", "Rogue Iron", "Six Sided Discs", "Wham-O", "Zing", "DG Max Wax", "FlighTowel", "dgNomad",
  ],
};
