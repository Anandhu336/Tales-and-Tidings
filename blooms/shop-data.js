/* Blooms by Bincy: the built-in shop data.
   Shop details, the bouquets and their prices, the categories, the colour stories and the wedding-date rules all live here.
   Easiest way to change them: the admin page (admin/ on the site). Once something is saved there, the shop shows the
   admin's version and this file is only the starting point (and the fallback if the database cannot be reached).
   Editing this file by hand still works while nothing has been saved on the admin page. Keep the quotes, commas and brackets as they are. */
window.BLOOMS = {
  // When this file was last changed. The newest version wins: a save on the admin page newer than this replaces
  // this file on the shop; changing this file (and moving this date on) replaces an older admin save.
  editedAt: '2026-11-26T21:33:43Z',

  // WhatsApp number: country code + number, digits only. Example: '919876543210'
  // Leave it empty ('') until it is ready: the WhatsApp buttons still work, the customer just picks who to send to.
  whatsapp: '',
  // How the phone number is shown on the Contact page and footer. Example: '+91 98765 43210'
  phoneDisplay: '',
  email: '',
  instagram: 'blooms_by_bincy',
  place: 'Adimali, Idukki, Kerala',

  // The message a WhatsApp button starts with when the page does not say anything more specific.
  whatsappHello: 'Hello Blooms by Bincy! I would like to ask about a wedding bouquet.',

  /* ---------- wedding dates ----------
     leadDays: how many days ahead a wedding must be booked.
     blockedDates: days you are not taking orders (holidays, fully booked...). Format 'YYYY-MM-DD'.
     (Later the admin page will fill these in from the orders; until then, edit this list.) */
  leadDays: 14,
  blockedDates: [
    // '2026-12-25',
  ],

  /* ---------- the big photos at the top ----------
     The photos fill the whole top of the page and fade from one to the next every few seconds
     (only the first shows if there is one). On phones the photo sits above the heading.
     image:  the photo's name in assets/blooms/photos/. Each photo needs two sizes there, wide like a landscape photo:
             NAME-wide-800.jpg (800 pixels wide) and NAME-wide-1600.jpg (about 1600 wide).
     alt:    a short description for people using screen readers
     focus:  optional, the part of the photo to keep in view when it is cropped, across then down. Example: '60% 40%'
     Only use photos Bincy took or has a licence/permission for. */
  heroSlides: [
    { image: 'sunset-bride', focus: '55% 50%',
      alt: 'A bride in a lace gown holding a cascade bouquet of ivory and blush flowers at sunset' },
    { image: 'sunset-hands', focus: '50% 50%',
      alt: 'A bride and groom holding hands with a bouquet of ivory and dusty blue roses at sunset' }
  ],

  /* ---------- the Instagram strip ("Follow our blooms on Instagram") ----------
     Up to 8 photos, in this order. Change them on the admin page whenever Bincy posts something new.
     image: a file in assets/blooms/photos/ (like 'ig-1.jpg') or a web address (photos uploaded on the admin page)
     link:  the Instagram post it opens (leave out to open the profile)
     videoFile: for a Reel, the video file uploaded on the admin page: it plays on the page in its own player
     video: true for a Reel without an uploaded file: shows a play button and opens the post on Instagram
     alt:   a short description of the photo */
  instagramPosts: [
    { image: 'ig-1.jpg', alt: 'The Lavender Cascade bouquet on Instagram' },
    { image: 'ig-2.jpg', alt: 'Instagram post: how to order your wedding bouquet in three steps' },
    { image: 'ig-3.jpg', alt: 'Instagram post: find your bouquet style, cascade or round' },
    { image: 'ig-4.jpg', alt: 'Instagram post: from a seed to a bloom' }
  ],

  /* ---------- "Brides with our blooms": a small section of real couples with their bouquets ----------
     photo:   their photo (uploaded on the admin page, or a file in assets/blooms/photos/)
     names:   e.g. 'Anu & Joel'
     quote:   optional, one or two short sentences in their own words
     place:   optional, e.g. 'Adimali · May 2026'
     bouquet: optional, the id of the bouquet they carried (adds a link to it)
     credit:  optional, the photographer, e.g. '123 Wedding Studio' (shown as "Photo: …")
     Only use photos and words the couple has agreed to share. The section stays hidden while this list is empty. */
  reviews: [
    { photo: 'couple-1', bouquet: 'pastel-peony-set', credit: '123 Wedding Studio' },
    { photo: 'couple-2', bouquet: 'pastel-peony-set', credit: '123 Wedding Studio' }
  ],

  /* ---------- colour stories (the "Shop by colour story" chips) ----------
     id: a short name used by the bouquets below. colours: the little dots, light to dark is fine. */
  colourStories: [
    { id: 'lavender-plum', name: 'Lavender & Plum', colours: ['#A894D0', '#5E3A5B', '#F4EEE2'] },
    { id: 'blush-ivory',   name: 'Blush & Ivory',   colours: ['#E9B9C4', '#F4EEE2', '#9BB08C'] },
    { id: 'all-white',     name: 'All White',       colours: ['#FFFFFF', '#F4EEE2', '#9BB08C'] },
    { id: 'peach-cream',   name: 'Peach & Cream',   colours: ['#EDB99A', '#F3E7CF', '#9BB08C'] },
    { id: 'dusty-blue',    name: 'Dusty Blue',      colours: ['#5B7895', '#BFD0E2', '#FFFFFF'] }
  ],

  /* ---------- categories (the round icons above the bouquets) ----------
     id: used by the bouquets below ('all' shows everything). icon: a file in assets/blooms/icons/. */
  categories: [
    { id: 'all',          name: 'All bouquets', icon: 'cat-all-bouquets.svg' },
    { id: 'cascade',      name: 'Cascade',      icon: 'cat-cascade.svg' },
    { id: 'bridesmaids',  name: 'Bridesmaids',  icon: 'cat-bridesmaids.svg' },
    { id: 'flower-girls', name: 'Flower girls', icon: 'cat-flower-girls.svg' },
    { id: 'baptism',      name: 'Baptism',      icon: 'cat-baptism.svg' },
    { id: 'sets',         name: 'Bridal sets',  icon: 'cat-couples-sets.svg' }
  ],

  /* ---------- the bouquets ----------
     no:        the number shown on the card ("No. 01")
     id:        a short name with no spaces, used in links
     name:      shown on the card
     category:  one of the category ids above, or another word (e.g. 'bridal', 'fresh'): those show under "All bouquets".
                Categories and colour stories with no bouquets in them are hidden in the shop
     label:     the word shown after the number, e.g. 'Cascade'
     price:     optional "From ₹" price, a plain number. Leave it out to show "Price on request" with a WhatsApp enquiry button
     per:       optional note after the price, e.g. 'each'
     colours:   the dots on the card (any colours)
     stories:   which colour-story chips show this bouquet (ids from colourStories)
     image:     optional main photo in assets/blooms/photos/ (leave out to show the drawing and "Photo coming soon")
     photos:    optional more photos for the bouquet's own page, e.g. ['name-2', 'name-3'] (each needs -400 and -800 sizes)
     description: a few sentences for the bouquet's own page
     illus:     optional drawing in assets/blooms/illus/ used when there is no photo (a small flower shows otherwise)
     tag:       optional little label on the photo, e.g. 'Signature'
     featured:  true to show it first under "Sort: Featured"
     hidden:    true to keep it out of the shop for now */
  products: [
    { no: 1, id: 'lavender-cascade', name: 'The Lavender Cascade', category: 'cascade', label: 'Cascade',
      colours: ['#5E3A5B', '#A894D0', '#F1D9C8', '#F4EEE2', '#E9B9C4'], stories: ['lavender-plum'],
      image: 'lavender-cascade', tag: 'Signature', featured: true,
      description: 'A flowing cascade in lavender, plum and blush, with ivory blooms and soft greenery trailing towards the hem. Made for brides who want something romantic and a little dramatic.',
      alt: 'The Lavender Cascade: a handmade cascade bouquet of purple and blush roses, lilac peonies, ivory dahlias and greenery' },
    { no: 2, id: 'pastel-peony-set', name: 'Pastel Peony Bridal Set', category: 'sets', label: 'Bridal set',
      colours: ['#E9B9C4', '#B9A9D6', '#F4EEE2', '#F2C9A8'], stories: ['blush-ivory', 'lavender-plum'],
      image: 'pastel-peony-set', photos: ['blush-rose-hoop'],
      description: 'A full, round bridal bouquet of pastel peonies in blush, lilac, peach and ivory, with a matching flower hoop for your bridesmaid or flower girl.',
      alt: 'A round bridal bouquet of pastel pink, lilac and ivory peonies with a matching flower hoop' },
    { no: 3, id: 'blush-garden-round', name: 'Blush Garden Round', category: 'bridal', label: 'Round bridal',
      colours: ['#EFC0CC', '#C98BC4', '#F4EEE2', '#9BB08C'], stories: ['blush-ivory'],
      image: 'blush-garden-round',
      description: 'A soft round bouquet of blush and lilac roses with white blossoms and garden greenery, finished with long white ribbons.',
      alt: 'A round bouquet of blush and lilac roses, white blossoms and greenery, tied with white ribbons' },
    { no: 4, id: 'blush-rose-hoop', name: 'Blush Rose Hoop', category: 'bridesmaids', label: 'Flower hoop',
      colours: ['#E7A3A6', '#F2C9A8', '#F4EEE2', '#C9B8DE'], stories: ['blush-ivory', 'peach-cream'],
      image: 'blush-rose-hoop', photos: ['pastel-peony-set'],
      description: 'A light white hoop with a cluster of peach and pink roses, an ivory chrysanthemum and fresh greenery. Lovely for bridesmaids and flower girls, and it pairs with the Pastel Peony Bridal Set.',
      alt: 'A white flower hoop with peach and pink roses, an ivory chrysanthemum and fresh greenery' },
    { no: 5, id: 'pearl-calla-hoop', name: 'Pearl Calla Hoop', category: 'bridesmaids', label: 'Pearl hoop',
      colours: ['#FFFFFF', '#F4EEE2', '#4E8A3A'], stories: ['all-white'],
      image: 'pearl-calla-hoop',
      description: 'A string-of-pearls hoop with white calla lilies, green leaves and a satin bow. Simple, elegant and easy to carry.',
      alt: 'A pearl hoop with white calla lilies, green leaves and a satin ribbon bow' },
    { no: 6, id: 'classic-red-roses', name: 'Classic Red Roses', category: 'fresh', label: 'Fresh roses',
      colours: ['#B5121B', '#FFFFFF', '#5E8C4A'], stories: [],
      image: 'classic-red-roses',
      description: 'Fresh red roses with baby’s breath, wrapped in black and tied with a white ribbon. A classic gift for anniversaries, birthdays or simply to say I love you.',
      alt: 'Fresh red roses with baby’s breath, wrapped in black paper and tied with a white ribbon' }
  ]
};
