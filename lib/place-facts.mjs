// What the recommender knows about each place in the catalogue, in our own words.
//
// DRAFT, 22 December 2026. Written by Claude from general knowledge of Boston and the walks' own notes. Nothing is copied
// from Google, and the money and minutes are round guesses at a usual visit, never a price. A ✓ is the founder's, the same
// day: right about what it's good for (every 7 or more, and only those), the minutes and the dollars. They weren't shown the
// numbers under 7 or the kind. Without a ✓, nobody has checked it. A row changed after a visit is worth more than all of these.
//
// kind: one of the six the pairing table knows (lib/itinerary.mjs). Shops, markets, streets and squares are filed under
// "neighborhood", bars under "restaurant", landmarks under "museum" when you go for what happened there, and bridges,
// piers and paths under "park": provisional, until the founder gives them rows of their own.
// Then eight attributes from 0 to 10: the founder's four (architecture, nature, food, culture), then entertainment,
// history, shopping, and how lively it is. Then dollars a person and minutes there.
// null: not somewhere to send a person (a station, a gate, "pick a spot on Centre Street", or a second id for one place).
const N = null;
const ROWS = {
  //                             kind            arc nat foo cul ent his sho liv   $  min
  "ChIJs0kxSjWo4okR6109vVboQ64": ["cafe",           3, 0, 10, 4, 1, 4, 1, 8, 8, 20], // Mike's Pastry ✓
  "ChIJT6uL2Yhw44kRQC4VpTehlhs": ["cafe",           3, 0, 10, 4, 1, 4, 1, 6, 8, 20], // Modern Pastry ✓
  "ChIJSQ-HS4lw44kRA0iC6zNgsbU": ["cafe",         2, 0, 9, 3, 1, 3, 1, 4, 8, 15],  // Bova's Bakery ✓
  "ChIJH5ZbaI9w44kR2DZHaiooMtk": ["neighborhood",   3, 1, 9, 4, 2, 1, 7, 7, 14, 40], // Boston Public Market
  "ChIJNdGapYdw44kRI811C71Xmao": ["park",           4, 7, 3, 4, 2, 2, 0, 6, 0, 25],  // Rose Kennedy Greenway
  "ChIJiaZEVn1w44kRT-Riu2Bzf30": ["park",         5, 6, 1, 3, 1, 6, 0, 6, 0, 20],  // Long Wharf
  "ChIJhdC_YH1w44kRSX0V1oo9pt0": ["park",           3, 6, 0, 3, 5, 1, 1, 6, 0, 15],  // New England Aquarium plaza
  "ChIJofQX5otw44kRqb2cIZLlfrw": ["museum",         8, 1, 0, 6, 1, 10, 1, 4, 6, 35], // Old North Church
  "ChIJKRXowbtz44kRORvv6Mx_MDw": ["restaurant",     3, 0, 10, 4, 1, 2, 0, 8, 30, 70], // Giacomo's
  "ChIJF3rvYGt444kR84UIiW8PNN0": N, // Boston Common, by its visitor center: the Common itself is below
  "ChIJDXUUlIRw44kRT_pEDqwG790": ["museum",         5, 3, 0, 5, 0, 10, 0, 3, 0, 20], // Granary Burying Ground
  "ChIJh-tZaIRw44kR140lhfNrc_g": ["museum",       9, 0, 0, 6, 1, 10, 0, 5, 0, 15], // Old State House, from outside
  "ChIJpyiwa4Zw44kRBQSGWKv4wgA": ["neighborhood",   8, 0, 6, 4, 4, 8, 8, 9, 0, 40],  // Faneuil Hall
  "ChIJ6w6dMZ1w44kR_UV15er0TqU": ["neighborhood",   4, 0, 0, 7, 1, 5, 9, 3, 0, 30],  // Brattle Book Shop ✓
  "ChIJQ6ujkkX42oARDshlYHXqfWs": ["neighborhood",   2, 0, 0, 7, 1, 4, 8, 2, 0, 25],  // Commonwealth Books ✓
  "ChIJlTGo_U5x44kRXD5QYryFWgs": ["cafe",           6, 0, 6, 6, 1, 2, 8, 5, 10, 45], // Beacon Hill Books & Cafe ✓
  "EhtDaGFybGVzIFN0LCBCb3N0b24sIE1BLCBVU0EiLiosChQKEgmX67hHmXDjiRH4RhpC8GRCSRIUChIJT84qgp5w44kR2MRBT4FBDq0":
    ["neighborhood",                              8, 1, 6, 4, 1, 6, 8, 7, 0, 30],  // Charles Street ✓
  "ChIJhWeElZ5w44kRiPc12XE8H3Y": ["neighborhood",   10, 1, 0, 3, 0, 8, 0, 3, 0, 10], // Acorn Street ✓
  "ChIJk4Int55w44kRIYkOLzCGl1s": ["neighborhood",   9, 4, 0, 3, 0, 8, 0, 1, 0, 10],  // Louisburg Square ✓
  "ChIJQaVVg5xw44kRsHwgE2eA_GQ": ["museum",         10, 1, 0, 5, 0, 9, 0, 3, 0, 20], // Massachusetts State House ✓
  "ChIJszVjRqJw44kR4cN4jvmDeEg": ["park",           7, 7, 0, 2, 0, 4, 0, 4, 0, 20],  // Longfellow Bridge ✓
  "ChIJPw35rvp544kRmrF_tPSFoiI": ["park",           2, 10, 0, 2, 1, 2, 0, 5, 0, 40], // Charles River Esplanade ✓
  "ChIJJ6Im5Jhw44kRap5Y5x2_XJw": ["park",           6, 7, 0, 6, 4, 4, 0, 4, 0, 10],  // Hatch Shell ✓
  "ChIJu2Argp5w44kRAecWXgt_18s": ["park",           4, 10, 0, 5, 1, 6, 0, 6, 0, 30], // Public Garden ✓
  "ChIJKyNuvJ1w44kRBE-pe_yDhj8": ["park",         3, 8, 1, 4, 3, 8, 0, 7, 0, 30],  // Boston Common
  "ChIJxWXLbQ9644kRv1Ax9nlEU5o": ["neighborhood",   8, 1, 6, 4, 2, 4, 10, 9, 0, 45], // Newbury Street
  "ChIJPWuhSAV644kRBAzOCF4Bqno": ["cafe",           3, 0, 8, 6, 2, 1, 8, 6, 14, 45], // Trident Booksellers & Cafe
  "ChIJU_ibQgx644kRc6zBW_5d1Lk": ["museum",         10, 1, 2, 9, 1, 8, 0, 4, 0, 45], // Boston Public Library
  "ChIJNRQDqRp644kRSGnmtOTWXvA": ["restaurant",     2, 0, 7, 3, 4, 1, 0, 8, 22, 60], // Bukowski Tavern
  "ChIJD48FTwV644kRwgj7zV3pHHs": ["neighborhood",   1, 0, 0, 5, 4, 1, 9, 6, 0, 25],  // Newbury Comics
  "ChIJSYXWkop544kRvTojD82gxdo": ["museum",         10, 5, 2, 10, 1, 8, 1, 3, 22, 90], // Isabella Stewart Gardner Museum ✓
  "ChIJS3rn5w1644kRZNWVxNY_Ay8": ["museum",         8, 1, 3, 10, 2, 7, 2, 5, 27, 120], // Museum of Fine Arts ✓
  "ChIJtSsNQLd544kRu-YMno6zDcI": ["restaurant",     5, 0, 9, 4, 5, 1, 1, 9, 22, 60], // Time Out Market ✓
  "ChIJEXx2Rxx644kRAYQg4Vefphc": ["park",           1, 9, 1, 3, 0, 5, 0, 2, 0, 25],  // Fenway Victory Gardens
  "ChIJq9vVrB9644kRFIkWw3hiqfE": ["park",           2, 9, 0, 3, 0, 2, 0, 2, 0, 20],  // Kelleher Rose Garden
  "ChIJ7evxLTlx44kRcoKVKgX2PnQ": ["neighborhood",   2, 1, 8, 3, 7, 0, 9, 10, 15, 60], // Snowport Holiday Market ✓
  "EjBIYXJib3J3YWxrICYgU2VhcG9ydCBCbHZkLCBCb3N0b24sIE1BIDAyMjEwLCBVU0EiZiJkChQKEgk3ez-HeHDjiRHD2LM8gS4RZhIUChIJN3s_h3hw44kRw9izPIEuEWYaFAoSCXWd-0x4cOOJER4Vws80PtZ4GhQKEgmTvM0bf3DjiREjXRH2iNb8ECIKDdUOPhkVRAOo1Q":
    ["park",                                      5, 7, 1, 2, 1, 1, 0, 5, 0, 25],  // Seaport Harborwalk
  "ChIJxTCEOnlw44kROtPtIpMFsXo": ["museum",         9, 5, 1, 10, 2, 0, 2, 4, 20, 75], // Institute of Contemporary Art
  "ChIJxWMZfX5w44kR-KcuxAhVhtE": ["park",         5, 7, 0, 2, 0, 1, 0, 4, 0, 20],  // Fan Pier Harborwalk
  "ChIJk7zNG39w44kRI10R9ojW_BA": N, // Seaport dinner
  "ChIJ4bwEPIBw44kRs7STmn977tE": ["museum",         4, 3, 1, 6, 8, 10, 1, 6, 36, 75], // Boston Tea Party Ships & Museum
  "ChIJE3_Xmn9644kRa-EdtLdShyc": ["park",         5, 6, 0, 4, 1, 4, 0, 3, 0, 20],  // Fort Point Channel
  "ChIJCZW7nm5644kR-2qEbbiAJKc": ["neighborhood", 3, 0, 6, 6, 6, 1, 10, 9, 10, 60], // SoWa Christmas Market
  "ChIJzV9PsW9644kRinFuvjxqFqI": ["museum",         6, 0, 0, 9, 2, 2, 5, 4, 0, 40],  // Thayer Street galleries
  "ChIJ-3NgJxV644kRbPGywx5FjBU": ["cafe",         3, 0, 9, 2, 0, 0, 0, 6, 10, 25], // Flour Bakery
  "ChIJ-YyTcQB744kRhO6c0xHv8V8": ["cafe",         1, 0, 9, 4, 0, 0, 0, 5, 7, 15],  // Golden Crust Bakery ✓
  "ChIJrwxCHTJ744kR1ihIMwPQ_RM": ["cafe",           2, 0, 8, 3, 1, 0, 0, 6, 8, 20],  // Molly Tea ✓
  "ChIJoZacmYRw44kRz81praiJwLI": ["cafe",           8, 0, 7, 4, 0, 9, 0, 4, 14, 30], // Omni Parker House ✓
  "ChIJfXXFQ3h644kRzPUzSY4Y5aA": ["neighborhood",   7, 1, 5, 7, 1, 6, 3, 7, 0, 10],  // Chinatown Gate ✓
  "ChIJNV_xBgd744kRIn4AzdC3J8E": ["restaurant",     2, 0, 9, 5, 2, 0, 0, 8, 35, 90], // Liuyishou Hotpot ✓
  "ChIJL8vfPXh644kR6sQ4_N8EPLQ": ["cafe",           1, 0, 8, 5, 0, 1, 0, 5, 6, 15],  // Chinatown bakery ✓
  "ChIJDxpOQUN344kRQx6duCvjWYw": ["neighborhood",   3, 0, 0, 8, 1, 5, 9, 5, 0, 30],  // Harvard Book Store ✓
  "ChIJzeMXSEN344kR9ZoF6_WFWys": ["neighborhood",   3, 0, 0, 9, 0, 6, 7, 2, 0, 20],  // Grolier Poetry Book Shop
  "ChIJeR5CUF1344kRzZp_KviciKU": ["neighborhood",   2, 0, 0, 7, 0, 3, 8, 3, 0, 25],  // Raven Used Books
  "ChIJGXn4REN344kRoIRbQpxqE1A": ["restaurant",     3, 0, 8, 3, 1, 4, 0, 7, 20, 50], // Mr. Bartley's
  "ChIJbaeXiER344kRR_f4e89EQuM": ["museum",         9, 1, 2, 10, 1, 6, 1, 4, 0, 75], // Harvard Art Museums
  "ChIJe9YuL0F344kRe7q8SEaMPWE": ["museum",         6, 6, 0, 8, 3, 6, 1, 4, 15, 75], // Harvard Museum of Natural History
  "ChIJHQHIzlx344kRTpLoEhss3RM": N, // Harvard Square coffee
  "ChIJf4o76W9344kRN7D8WA28YVs": ["neighborhood",   9, 3, 1, 4, 0, 8, 3, 4, 0, 20],  // Brattle Street ✓
  "ChIJi_uCw4F344kR-dbyORL6vxw": ["park",         7, 10, 0, 5, 0, 8, 0, 1, 0, 60], // Mount Auburn Cemetery ✓
  "ChIJQaq4Slx344kROQhk-Oohgbw": ["park",         6, 7, 0, 2, 1, 4, 0, 3, 0, 10],  // Weeks Footbridge ✓
  "ChIJjzNYF1d344kR08A8CZJhMWs": ["park",           2, 8, 0, 1, 0, 1, 0, 3, 0, 25],  // Charles riverbank path ✓
  "ChIJycrdx61w44kRRrGiEH8nGRU": ["neighborhood",   2, 0, 0, 4, 4, 2, 10, 5, 0, 45], // Garment District
  "ChIJMzhNVv5544kRqKx1Mlb1iLA": ["museum",         6, 0, 0, 9, 1, 0, 0, 2, 0, 40],  // MIT List Visual Arts Center
  "ChIJF3-Ltq5w44kRmtQs_tBFM-I": N, // Kendall food
  "ChIJ6ZPQHapw44kR0GWA414vJOI": ["park",           9, 6, 0, 4, 0, 5, 0, 4, 0, 15],  // Killian Court ✓
  "ChIJOwQCbKpw44kRq8xD4Cl-m74": ["museum",       6, 0, 0, 6, 1, 4, 0, 5, 0, 15],  // Infinite Corridor ✓
  "ChIJi6NXQgR644kRT9UONmWxwXU": ["park",           7, 7, 0, 3, 2, 7, 0, 4, 0, 20],  // Harvard Bridge ✓
  "ChIJPyxN1zR344kRXbeHLbcliiA": ["neighborhood",   4, 0, 7, 5, 5, 1, 8, 8, 8, 40],  // Bow Market ✓
  "ChIJETri2jR344kR548MgOJDkm0": ["restaurant",     3, 0, 7, 2, 4, 0, 0, 8, 16, 60], // Remnant Brewing ✓
  "ChIJ3WhYLMtw44kRSGYMDNO7oU8": ["cafe",           2, 0, 9, 1, 0, 0, 0, 5, 6, 15],  // Union Square Donuts ✓
  "ChIJRXB-Gj1344kRdaWPOQfNrkA": ["neighborhood", 2, 0, 1, 7, 1, 1, 8, 4, 0, 25],  // Porter Square Books ✓
  "ChIJV1wE6Bh344kRUrVbHX8CkaM": ["neighborhood",   4, 1, 6, 5, 6, 2, 5, 8, 0, 25],  // Davis Square ✓
  "ChIJoeqWSh9344kRe2ICgJs6oEQ": ["theater",        7, 0, 2, 8, 10, 5, 0, 6, 13, 120], // Somerville Theatre ✓
  "ChIJr72N8dx244kRUVUeRqZYhc4": N, // Medford/Tufts
  "ChIJpf2Ueth244kRq5aOVLpoEP0": N, // Ball Square cafes
  "Ei5Tb21lcnZpbGxlIENvbW11bml0eSBQYXRoLCBTb21lcnZpbGxlLCBNQSwgVVNBIi4qLAoUChIJi9WG4CN344kRgxKgO8nzFfESFAoSCWXh9Xspd-OJEQN7-diZd5B6":
    ["park",                                      1, 6, 0, 2, 0, 1, 0, 3, 0, 30],  // Somerville Community Path
  "ChIJsTiDir5w44kR4Jznwhc118w": N, // Lechmere
  "ChIJyZFSZ-Nx44kR85NUePQYDYM": ["museum",       2, 0, 1, 3, 10, 0, 4, 7, 32, 120], // LEGO Discovery Center
  "ChIJQ3Xr3thw44kR2Pn3NgITTGU": ["park",           2, 7, 0, 1, 1, 1, 0, 3, 0, 25],  // Assembly Square park
  "ChIJ0zzNR99w44kRviB-llzopCk": N, // Assembly Row dinner
  "ChIJw74QWDZ344kRGlRxj2SDTv4": ["theater",        2, 0, 0, 1, 9, 0, 0, 7, 35, 120], // Boston Bouldering Project Somerville
  "ChIJZeH1eyl344kRA3v52Jl3kHo": N, // Nearby brewery or cafe
  "ChIJjzxRaW5544kR0OylQpEidVg": ["restaurant",     2, 0, 8, 3, 0, 0, 0, 5, 13, 35], // Chilacates
  "ChIJL_Ph13J544kRFsb24KWaoOk": ["park",           2, 10, 0, 2, 1, 3, 0, 4, 0, 40], // Jamaica Pond
  "ChIJaxH09Dh544kRyBRUrinxRfQ": ["park",           2, 10, 0, 5, 0, 5, 0, 2, 0, 75], // Arnold Arboretum
  "ChIJLeAnL3d544kR-5ySCmGnFT4": ["restaurant",   3, 0, 9, 6, 3, 0, 4, 6, 32, 75], // Tres Gatos
  "ChIJbc2ddgB544kR5vpkGvkm8qo": N, // Forest Hills Gate, a way into the Arboretum
  "ChIJfVNaTDF544kRX_8_gEkgcfE": ["park",           1, 9, 0, 2, 0, 1, 0, 1, 0, 30],  // Peters Hill
  "ChIJ3TbbzWp544kR6zbOZS0MNnM": N, // Hunnewell Visitor Center, inside the Arboretum
  "EhpDZW50cmUgU3QsIEJvc3RvbiwgTUEsIFVTQSIuKiwKFAoSCRG8DTIxeeOJEfpWVCL83v4aEhQKEgnRGeQrcnnjiRESGCayZ2wSMw": N, // Centre Street cafe
  "ChIJeRyjfXt544kRdjPWKIshi2A": ["restaurant",     5, 0, 6, 3, 6, 5, 1, 8, 15, 60], // Samuel Adams Boston Brewery
  "ChIJtf3SqW5544kRmpw84IAz4fM": ["restaurant",     3, 0, 9, 3, 1, 0, 0, 6, 45, 80], // Vee Vee
  "ChIJc4qflWhw44kRChZpVxrY5c0": ["park",           4, 9, 0, 3, 1, 3, 0, 4, 0, 30],  // Piers Park
  "ChIJYZCJ4l1w44kRJepl5BZnZpQ": ["park",           3, 8, 0, 1, 1, 1, 0, 3, 0, 25],  // LoPresti Park
  "ChIJ05TyhURw44kRxqoBZ3mJu-M": ["restaurant",   2, 0, 9, 3, 1, 5, 0, 7, 18, 50], // Santarpio's Pizza
  "ChIJZe1An-ht44kRWfHchPNKQFE": ["park",         3, 9, 1, 2, 2, 5, 0, 5, 0, 45],  // Revere Beach
  "ChIJf-dAceZt44kRdXal3DRclcw": ["restaurant",   1, 1, 8, 2, 0, 5, 0, 6, 16, 30], // Kelly's Roast Beef
  "ChIJwRto279544kRlRlJVfZgnCc": ["neighborhood",   3, 0, 0, 8, 2, 3, 9, 5, 0, 30],  // Brookline Booksmith
  "ChIJa7E7v79544kRcRrzGXAxqLE": ["theater",        8, 0, 2, 9, 10, 6, 0, 6, 17, 120], // Coolidge Corner Theatre
  "ChIJw9e4GPJ544kRhnL_FK4-4qw": ["cafe",         2, 0, 9, 4, 0, 0, 0, 4, 8, 20],  // Japonaise Bakery
  "ChIJ8dR9gPB544kRjSimW-0Eunw": ["park",         2, 6, 0, 1, 1, 0, 0, 6, 0, 20],  // BU Beach
  "ChIJ6etNTx1644kRqbTIgcjBSSg": ["restaurant",     6, 0, 9, 3, 1, 1, 0, 8, 32, 75], // Eastern Standard
  "ChIJ3XyYKR5644kRad_7oDpJVm4": ["park",           3, 9, 0, 3, 0, 5, 0, 2, 0, 30],  // Back Bay Fens
  "ChIJ7_Ne2QR644kRqjaIFsBEetI": ["restaurant",     6, 0, 10, 5, 1, 1, 0, 6, 90, 90], // Uni
  "ChIJk5z57wR644kRkI8Zhi7wak0": ["restaurant",     3, 0, 10, 5, 2, 0, 0, 5, 150, 150], // Asta
  "ChIJ95EjMYB644kRHrS_JLt0-Lg": ["restaurant",   5, 0, 10, 3, 1, 1, 0, 8, 45, 75], // Row 34
  "ChIJJwdeI3lw44kRDYlkiHXoBtg": ["restaurant",     7, 3, 10, 3, 1, 0, 0, 7, 70, 90], // Woods Hill Pier 4
  "ChIJi8i90wxx44kRmSbB2MZ0Xw0": ["park",           5, 7, 0, 2, 0, 1, 0, 4, 0, 15],  // Boston Harborwalk at Pier 4
  "ChIJpy_kjftx44kRbUWXd3m1F_8": ["restaurant",     5, 0, 9, 3, 1, 0, 4, 6, 45, 75], // The Block at Woods Hill
  "ChIJYfjuu2R644kRH48V02BFxn0": ["restaurant",     3, 0, 8, 3, 3, 0, 0, 8, 26, 70], // Moonshine 152
  "ChIJD6hLdH5w44kRr0MYf4uJWME": N, // Fort Point Channel crossing
  "ChIJvcT2PAB544kRlurV9gc6qVQ": ["restaurant",     3, 0, 10, 6, 1, 0, 0, 6, 26, 60], // Jahunger
  "ChIJgaT0OeR544kRDWVr7eYaS-g": ["park",         2, 8, 0, 1, 1, 3, 0, 3, 0, 30],  // Magazine Beach Park
  "ChIJC35Yf1B344kRAg1CTTMsPU8": ["restaurant",     6, 0, 10, 4, 1, 0, 0, 7, 75, 90], // Pammy's
  "ChIJJfNY00p344kRnW7YLC-lDc0": ["restaurant",   5, 0, 8, 5, 4, 0, 0, 8, 40, 75], // Saigon Babylon
  "ChIJv13BqbRw44kR0HqaiExIsbg": ["restaurant",     5, 0, 9, 3, 1, 1, 0, 6, 32, 75], // Puritan & Company
  "ChIJ8QMacwBx44kRpi5ghDUdmPg": ["cafe",           2, 0, 9, 3, 0, 0, 0, 5, 8, 15],  // Michette (Inman)
  "ChIJC5eyB0J344kRIgcXIHRzdK4": ["park",           2, 7, 0, 2, 1, 7, 0, 4, 0, 20],  // Cambridge Common
  "ChIJw8s7xYN344kRcUwums_PIGY": ["restaurant",     3, 0, 9, 5, 1, 0, 0, 6, 35, 75], // La Royal
  "ChIJS03YYr9544kRqpoJvSgIyWE": ["restaurant",     3, 0, 9, 5, 2, 0, 0, 7, 32, 70], // Mahaniyom
  "ChIJsygSvmF544kRbFn5BAw3U6w": ["restaurant",     3, 0, 9, 5, 1, 0, 0, 5, 40, 70], // Iru
  "ChIJj_zwcYhw44kRnACtdwYYGDI": ["park",           4, 7, 0, 3, 1, 4, 0, 5, 0, 20],  // Christopher Columbus Waterfront Park
  "ChIJ6diygIxw44kR92MflcNEOrk": ["park",           3, 7, 0, 2, 3, 4, 0, 4, 0, 20],  // Langone Park
  "ChIJEU121HZx44kRCj6Kq9xcz5s": ["restaurant",     5, 0, 9, 3, 2, 1, 0, 7, 55, 85], // Prima
  "ChIJWceaK4Nw44kR3HDuPVX0acU": ["restaurant",     8, 0, 9, 4, 4, 5, 0, 9, 55, 90], // Yvonne's
  "ChIJX531iwt644kRaJ9LqHM3rRk": ["restaurant",     5, 0, 10, 3, 1, 0, 0, 7, 48, 75], // Saltie Girl
  "ChIJVWKj6g5644kRSLjjyMWdG70": ["neighborhood",   10, 3, 1, 5, 2, 8, 2, 7, 0, 20], // Copley Square
  "ChIJ7WAYMA9644kRatCfTRfbjps": ["park",           7, 7, 0, 4, 0, 6, 0, 4, 0, 25],  // Commonwealth Avenue Mall
  "ChIJTRzF9w5644kRRYPN6R49ZDs": ["restaurant",     6, 0, 9, 2, 1, 1, 0, 6, 90, 90], // Abe & Louie's
};

const KEYS = ["architecture", "nature", "food", "culture", "entertainment", "history", "shopping", "lively"];
const fact = row => row && { category: row[0], ...Object.fromEntries(KEYS.map((key, i) => [key, row[i + 1] / 10])), cost: row[9], visitTime: row[10] };

/** Google place id -> { category, eight attributes from 0 to 1, cost, visitTime }, or null for one never to suggest. */
export const PLACE_FACTS = new Map(Object.entries(ROWS).map(([id, row]) => [id, fact(row)]));
