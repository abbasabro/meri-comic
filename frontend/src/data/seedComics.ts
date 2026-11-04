/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Seed Data for Meri Comic (FYP Exhibition Data)
 * Labelled MOCK as required by project specification.
 */

import { ComicProject, User } from '../types/comic';
import { SeedArtworks } from './panelArt';

export const SEED_CURRENT_USER: User = {
  id: 'usr_fyp_001',
  displayName: 'Hamza Tariq',
  email: 'hamza.tariq@seecs.edu.pk',
  availableCredits: 85,
  interfaceLanguage: 'en',
};

export const SEED_COMICS: ComicProject[] = [
  {
    id: 'comic_cursed_book_01',
    ownerId: 'usr_fyp_001',
    ownerName: 'Hamza Tariq',
    title: 'The Cursed Book',
    coverImageUrl: SeedArtworks.cursedBookCover,
    originalStory: 'Zain visits his ancestral haveli in Taxila during a storm. In the locked basement library, he discovers an unchained black leather tome bound in ancient inscriptions. Despite warning voices in his head, he unlocks the seal.',
    refinedStory: 'Act 1: A tempestuous night outside the decaying Taxila mansion. Zain seeks shelter in the damp cellar. Act 2: He stumbles onto a pedestal where an obsidian-bound grimoire hums with low vibration. Against his instincts, he cracks open the serpent clasp. Act 3: Shadows detach from the walls, murmuring forgotten Urdu incantations as Zain attempts to flee.',
    inputLanguage: 'english',
    dialogueLanguage: 'roman_urdu',
    genre: 'Horror',
    artStyle: 'Western comic',
    readingDirection: 'ltr',
    pageCount: 3,
    panelsPerPage: [2, 4, 3], // 2 on page 1, 4 on page 2, 3 on page 3
    visibility: 'public',
    generationStatus: 'completed',
    estimatedCredits: 18,
    actualCredits: 18,
    createdAt: '2026-10-24T14:30:00.000Z',
    updatedAt: '2026-10-27T08:15:00.000Z',
    lastSavedAt: '2026-10-27T08:15:00.000Z',
    characters: [
      {
        id: 'char_zain_01',
        name: 'Zain Malik',
        role: 'protagonist',
        appearance: 'Lean 24-year-old student, high cheekbones, disheveled jet-black hair',
        hair: 'Black, windblown',
        eyes: 'Dark brown, wide with anxiety',
        clothing: 'Khaki field jacket over charcoal sweater, mud-splattered boots',
        distinctiveFeatures: 'Silver wristwatch with cracked glass',
        personality: 'Curious academic, skeptical until confronted by horror',
        abilities: 'Can read archaic scripts',
        referenceImageIds: [],
      },
      {
        id: 'char_shadow_02',
        name: 'The Whispering Shade',
        role: 'antagonist',
        appearance: 'Formless shifting silhouette with faint amber gaze',
        hair: 'Smoke tendrils',
        eyes: 'Faint yellow embers',
        clothing: 'Tattered antique sherwani silhouette',
        distinctiveFeatures: 'No cast shadow, speaks in reverse syllables',
        personality: 'Vengeful, territorial entity',
        abilities: 'Controls physical shadows',
        referenceImageIds: [],
      }
    ],
    pages: [
      // Page 1 (2 panels)
      {
        id: 'page_cb_01',
        pageNumber: 1,
        layoutPattern: '2-horizontal',
        panels: [
          {
            id: 'panel_cb_1_1',
            panelNumber: 1,
            sceneDescription: 'Zain steps into the rain-drenched archway of the old Taxila library. Lightning illuminates the rotting cedar doors.',
            characterIds: ['char_zain_01'],
            imageUrl: SeedArtworks.cursed_p1_p1,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_1_1_1',
                characterId: 'char_zain_01',
                speakerName: 'Zain',
                text: 'Yeh darwaza... barson se band tha.',
                type: 'speech',
                x: 22,
                y: 18,
                tailDirection: 'bottom-left'
              }
            ],
            captions: [
              {
                id: 'cap_1_1_1',
                text: 'Taxila, 11:42 PM. Bijli ki garaj mein haveli cheekh rahi thi.',
                position: 'top-left'
              }
            ]
          },
          {
            id: 'panel_cb_1_2',
            panelNumber: 2,
            sceneDescription: 'Close-up of the antique stone pedestal in the center of the library. An open book lies upon it, bathed in a strange amber glow.',
            characterIds: [],
            imageUrl: SeedArtworks.cursed_p1_p2,
            generationStatus: 'completed',
            dialogue: [],
            captions: [
              {
                id: 'cap_1_2_1',
                text: 'Dard aur dhooan se bhari safhaat...',
                position: 'bottom-right'
              }
            ]
          }
        ]
      },
      // Page 2 (4 panels)
      {
        id: 'page_cb_02',
        pageNumber: 2,
        layoutPattern: '4-grid',
        panels: [
          {
            id: 'panel_cb_2_1',
            panelNumber: 1,
            sceneDescription: 'Zain slowly extends his trembling hand toward the iron serpent lock of the tome.',
            characterIds: ['char_zain_01'],
            imageUrl: SeedArtworks.cursed_p2_p1,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_2_1_1',
                characterId: 'char_zain_01',
                speakerName: 'Zain',
                text: 'Mujhe yeh nahi kholna chahiye...',
                type: 'thought',
                x: 35,
                y: 20,
                tailDirection: 'bottom-left'
              }
            ],
            captions: []
          },
          {
            id: 'panel_cb_2_2',
            panelNumber: 2,
            sceneDescription: 'The lock snaps open with an unnatural metallic clang. Spark of yellow light shoots out.',
            characterIds: [],
            imageUrl: SeedArtworks.cursed_p2_p2,
            generationStatus: 'completed',
            dialogue: [],
            captions: [
              {
                id: 'cap_2_2_1',
                text: 'Khatt! Zanjeer toot gayi.',
                position: 'top-left'
              }
            ]
          },
          {
            id: 'panel_cb_2_3',
            panelNumber: 3,
            sceneDescription: 'Dark misty tendrils swirl out of the book, taking the vague outline of glowing twin eyes.',
            characterIds: ['char_shadow_02'],
            imageUrl: SeedArtworks.cursed_p2_p3,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_2_3_1',
                characterId: 'char_shadow_02',
                speakerName: 'Awaz',
                text: 'Aakhir kaar... azaad!',
                type: 'whisper',
                x: 45,
                y: 25,
                tailDirection: 'bottom-right'
              }
            ],
            captions: []
          },
          {
            id: 'panel_cb_2_4',
            panelNumber: 4,
            sceneDescription: 'Zain stumbles backward in absolute terror, flashlight beam trembling wildly.',
            characterIds: ['char_zain_01'],
            imageUrl: SeedArtworks.cursed_p2_p4,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_2_4_1',
                characterId: 'char_zain_01',
                speakerName: 'Zain',
                text: 'KHUDA KHAIR! Yeh kya bala hai?!',
                type: 'shout',
                x: 25,
                y: 20,
                tailDirection: 'bottom-left'
              }
            ],
            captions: []
          }
        ]
      },
      // Page 3 (3 panels)
      {
        id: 'page_cb_03',
        pageNumber: 3,
        layoutPattern: '3-stacked',
        panels: [
          {
            id: 'panel_cb_3_1',
            panelNumber: 1,
            sceneDescription: 'Shadows crawl up the stone pillars, engulfing the moonlight from the arched windows.',
            characterIds: ['char_shadow_02'],
            imageUrl: SeedArtworks.cursed_p3_p1,
            generationStatus: 'completed',
            dialogue: [],
            captions: [
              {
                id: 'cap_3_1_1',
                text: 'Kamaray ki deewarein saans lene lageen.',
                position: 'top-left'
              }
            ]
          },
          {
            id: 'panel_cb_3_2',
            panelNumber: 2,
            sceneDescription: 'The tall shadow figure towers before the exit, wearing an antique amulet.',
            characterIds: ['char_shadow_02'],
            imageUrl: SeedArtworks.cursed_p3_p2,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_3_2_1',
                characterId: 'char_shadow_02',
                speakerName: 'Saya',
                text: 'Tum wapis nahi jaa sakte, Zain.',
                type: 'speech',
                x: 45,
                y: 28,
                tailDirection: 'bottom-left'
              }
            ],
            captions: []
          },
          {
            id: 'panel_cb_3_3',
            panelNumber: 3,
            sceneDescription: 'Zain runs down the long perspective corridor into the darkness as the door slams shut.',
            characterIds: ['char_zain_01'],
            imageUrl: SeedArtworks.cursed_p3_p3,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_3_3_1',
                characterId: 'char_zain_01',
                speakerName: 'Zain',
                text: 'Darwaza band ho gaya!',
                type: 'shout',
                x: 50,
                y: 20,
                tailDirection: 'bottom-right'
              }
            ],
            captions: [
              {
                id: 'cap_3_3_1',
                text: 'TO BE CONTINUED...',
                position: 'bottom-right'
              }
            ]
          }
        ]
      }
    ]
  },

  {
    id: 'comic_whispering_mountain_02',
    ownerId: 'usr_fyp_001',
    ownerName: 'Hamza Tariq',
    title: 'The Whispering Mountain',
    coverImageUrl: SeedArtworks.whisperingMountainCover,
    originalStory: 'An alpine expedition in the Karakoram range uncovers an ancient shrine carved into the glacier. The winds carry harmonious notes that reveal the location of a forgotten solar crystal.',
    refinedStory: 'High in the northern Karakoram peaks, solo cartographer Maya tracks acoustic anomalies. Reaching the glacial pass at sunrise, the whistling winds guide her to a crystalline shrine frozen beneath the ice.',
    inputLanguage: 'english',
    dialogueLanguage: 'english',
    genre: 'Fantasy',
    artStyle: 'Watercolor',
    readingDirection: 'ltr',
    pageCount: 1,
    panelsPerPage: [2],
    visibility: 'public',
    generationStatus: 'completed',
    estimatedCredits: 6,
    actualCredits: 6,
    createdAt: '2026-10-25T11:00:00.000Z',
    updatedAt: '2026-10-26T16:20:00.000Z',
    lastSavedAt: '2026-10-26T16:20:00.000Z',
    characters: [
      {
        id: 'char_maya_01',
        name: 'Maya Chen',
        role: 'protagonist',
        appearance: 'Endurance mountaineer with hooded alpine parka, climbing harness',
        hair: 'Dark braid tucked into beanie',
        eyes: 'Focused gray',
        clothing: 'Thermal gear with brass survey compass',
        personality: 'Methodical, calm under extreme altitude',
        referenceImageIds: [],
      }
    ],
    pages: [
      {
        id: 'page_wm_01',
        pageNumber: 1,
        layoutPattern: '2-horizontal',
        panels: [
          {
            id: 'panel_wm_1_1',
            panelNumber: 1,
            sceneDescription: 'Vast panorama of jagged Karakoram peaks bathed in morning alpine gold. A lone hiker stands atop the ridge.',
            characterIds: ['char_maya_01'],
            imageUrl: SeedArtworks.mountain_p1_p1,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_wm_1',
                characterId: 'char_maya_01',
                speakerName: 'Maya',
                text: 'The wind... it is playing a chord.',
                type: 'speech',
                x: 25,
                y: 22,
                tailDirection: 'bottom-left'
              }
            ],
            captions: [
              {
                id: 'cap_wm_1',
                text: 'Altitude: 5,400m. The pass was finally open.',
                position: 'top-left'
              }
            ]
          },
          {
            id: 'panel_wm_1_2',
            panelNumber: 2,
            sceneDescription: 'The cave opening carved with glowing golden runes inside the sheer granite face.',
            characterIds: [],
            imageUrl: SeedArtworks.mountain_p1_p2,
            generationStatus: 'completed',
            dialogue: [],
            captions: [
              {
                id: 'cap_wm_2',
                text: 'The sanctuary had waited two thousand winters.',
                position: 'bottom-right'
              }
            ]
          }
        ]
      }
    ]
  },

  {
    id: 'comic_chai_chaiwala_03',
    ownerId: 'usr_fyp_001',
    ownerName: 'Hamza Tariq',
    title: 'چائے اور چائے والا',
    coverImageUrl: SeedArtworks.chaiChaiWalaCover,
    originalStory: 'Lahore ki subah mein Bashir Chacha apni mashhoor doodh patti banate hain. Ek sust musafir pehli chuski leta hai aur bijli ki tarah jaag uthta hai.',
    refinedStory: 'Purani Anarkali Lahore mein fajar ke waqt Chacha Bashir ka karak tea stall sajta hai. Bartan se doodh patti ka kartab dekh kar sust grahak heran reh jaata hai.',
    inputLanguage: 'urdu_script',
    dialogueLanguage: 'urdu_script',
    genre: 'Comedy',
    artStyle: 'Cartoon',
    readingDirection: 'rtl',
    pageCount: 1,
    panelsPerPage: [2],
    visibility: 'public',
    generationStatus: 'completed',
    estimatedCredits: 6,
    actualCredits: 6,
    createdAt: '2026-10-26T07:10:00.000Z',
    updatedAt: '2026-10-26T09:40:00.000Z',
    lastSavedAt: '2026-10-26T09:40:00.000Z',
    characters: [
      {
        id: 'char_bashir_01',
        name: 'چچا بشیر (Chacha Bashir)',
        role: 'protagonist',
        appearance: 'Pur-umeed buzurg muskurahat, ghani moonchein, safaid kurta aur peela apron',
        hair: 'Safaid',
        eyes: 'Hansmukh',
        clothing: 'Khadi kurta aur chamakdar apron',
        personality: 'Chai ke ustaad',
        referenceImageIds: [],
      }
    ],
    pages: [
      {
        id: 'page_chai_01',
        pageNumber: 1,
        layoutPattern: '2-horizontal',
        panels: [
          {
            id: 'panel_chai_1_1',
            panelNumber: 1,
            sceneDescription: 'Chacha Bashir pouring boiling karak tea from 3 feet high with a proud energetic grin.',
            characterIds: ['char_bashir_01'],
            imageUrl: SeedArtworks.chai_p1_p1,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_chai_1',
                characterId: 'char_bashir_01',
                speakerName: 'چچا بشیر',
                text: 'سبحان اللہ! یہ ہے اصل لاہوری کڑک دودھ پتی!',
                type: 'speech',
                x: 55,
                y: 18,
                tailDirection: 'bottom-right'
              }
            ],
            captions: [
              {
                id: 'cap_chai_1',
                text: 'پرانی انارکلی، صبح کے ساڑھے چھ بجے۔',
                position: 'top-right'
              }
            ]
          },
          {
            id: 'panel_chai_1_2',
            panelNumber: 2,
            sceneDescription: 'The sleepy customer drinks a sip and his eyes pop wide open with cartoon electricity shockwaves.',
            characterIds: [],
            imageUrl: SeedArtworks.chai_p1_p2,
            generationStatus: 'completed',
            dialogue: [
              {
                id: 'dial_chai_2',
                speakerName: 'گاہک',
                text: 'او ہو! چچا جی نیند تو ایسے اڑی جیسے کوّا منڈیر سے!',
                type: 'shout',
                x: 40,
                y: 18,
                tailDirection: 'bottom-left'
              }
            ],
            captions: []
          }
        ]
      }
    ]
  }
];
