/** Client scenario quality suite. Source: LIST TEST CHATBOT DR BULJA.docx (20 verbatim questions).
 * This document does not provide canonical answer URLs. Never fabricate a
 * single expected URL for multi-source consulting, feasibility or privacy questions.
 * Automated diagnostics can test Vectorize retrieval and citation integrity,
 * but technical correctness and contractual claims require human review.
 */
export const SEMANTIC_CASES = [
  {
    "id": 0,
    "question": "I'm working for a small telecom equipment company, and we're looking for someone to help design RF components for our next-generation wireless product. We don't have an in-house RF design team. Does Dr. Bulja only provide consulting, or can you also help us with actual component design, prototyping, and manufacturing? How would we get started?",
    "expected_url": null
  },
  {
    "id": 1,
    "question": "I'm the product manager of a startup developing a compact wireless IoT device. Our engineering team says we need a custom antenna because the standard ones don't fit inside our enclosure. The device operates at 2.4 GHz, but I don't know whether we need a monopole or a patch antenna. Can Dr. Bulja help us choose? What information should I collect from my engineers before contacting you?",
    "expected_url": null
  },
  {
    "id": 2,
    "question": "We're designing a 3.5 GHz 5G base station and need a compact bandpass filter. Our current cavity filter is too large and heavy, but we can't afford significantly higher insertion loss. I've seen your work on distributed resonators. Would you recommend a conventional cavity filter or a distributed resonator design for our application? What are the trade-offs in size, performance, cost, and manufacturing?",
    "expected_url": null
  },
  {
    "id": 3,
    "question": "We need a custom RF bandpass filter operating from 3.4 to 3.6 GHz for a 5G base station, with insertion loss below 1.2 dB, return loss better than 18 dB, and high out-of-band rejection. The maximum available space is approximately 100 × 45 × 30 mm. Is this something your team could design? What additional specifications would you need before determining feasibility?",
    "expected_url": null
  },
  {
    "id": 4,
    "question": "We're considering outsourcing the design of a 28 GHz mm-wave filter for a commercial product. Before sharing our specifications, we'd like to understand your engagement model. Do you charge a one-time engineering fee, license existing technology, or both? Can we sign an NDA? Also, would we own the final design, and could you give us an approximate price and development timeline?",
    "expected_url": null
  },
  {
    "id": 5,
    "question": "We're having a problem with our existing 3.5 GHz cavity bandpass filter. At room temperature, the insertion loss is around 0.8 dB, but when the temperature reaches 85°C, it increases to 1.4 dB and the passband seems to shift. Our customer requires stable performance from -40°C to +85°C. Could your team help us redesign the filter? What would you investigate first?",
    "expected_url": null
  },
  {
    "id": 6,
    "question": "We're developing a 28 GHz wireless communication system that requires high-gain directional coverage with electronic beam steering. Our target antenna gain is at least 18 dBi, and we'd like to cover approximately ±60 degrees if possible. We're considering a phased array, a lens antenna, or a reconfigurable reflectarray. Which approach would you recommend for a compact commercial product, and what limitations should we expect?",
    "expected_url": null
  },
  {
    "id": 7,
    "question": "We're building a 16-element antenna array operating at 10 GHz. We need to dynamically control how much RF power is delivered to each antenna element while keeping phase errors and insertion losses as low as possible. Would a variable power divider be more suitable than combining fixed power dividers with variable attenuators? Can Dr. Bulja help design the complete feeding network rather than individual components?",
    "expected_url": null
  },
  {
    "id": 8,
    "question": "We're developing a battery-free IoT sensor powered entirely by ambient Wi-Fi energy at 2.45 GHz. The sensor requires 10 µW of continuous DC power and will be placed about 3 meters from a Wi-Fi transmitter operating at 20 dBm. We don't want to add a battery or a dedicated RF power transmitter. Can your rectenna designs provide enough power under these conditions? If not, what would we need to change?",
    "expected_url": null
  },
  {
    "id": 9,
    "question": "I read Dr. Bulja's research on electrochromic materials such as WO3 and NiO and their electrically tunable dielectric properties. We're interested in using this technology to build a reconfigurable antenna system for future 6G applications. Has this research already been turned into a commercially available product, or is it still at the experimental stage? If we wanted to develop a prototype based on this technology, what could Dr. Bulja realistically offer, and is there any published evidence demonstrating its performance?",
    "expected_url": null
  },
  {
    "id": 10,
    "question": "We're developing a compact 3.6 GHz ceramic bandpass filter for a 5G radio unit. Our specifications require a 400 MHz bandwidth, maximum insertion loss of 1.3 dB, at least 40 dB out-of-band rejection up to 12.75 GHz, and operation from -40°C to +85°C. The filter must fit within 40 × 19 × 6 mm. Our previous supplier couldn't meet the insertion-loss requirement without increasing the size. Could Dr. Bulja realistically help us achieve all these specifications? Which requirements are likely to conflict, and what would you recommend we compromise on first?",
    "expected_url": null
  },
  {
    "id": 11,
    "question": "Our RF transmitter operates at 3.5 GHz with an output power of 100 W. We're comparing two filters: Filter A has 0.5 dB insertion loss, while Filter B has 1.1 dB. Filter B is smaller and cheaper, but we're worried about heat generation inside the outdoor radio unit. Can you calculate how much RF power is lost in each filter and explain the potential thermal consequences? Would you choose the smaller filter, or is the additional loss too significant for a commercial 5G base station?",
    "expected_url": null
  },
  {
    "id": 12,
    "question": "We're integrating a new RF front-end for an FDD wireless system. Our transmitter operates between 3.40 and 3.50 GHz at 40 W, while the receiver operates between 3.51 and 3.61 GHz. We're experiencing excessive receiver interference when the transmitter is active. The system needs more than 90 dB of TX-to-RX isolation. Would you recommend using separate bandpass filters, a diplexer, or another architecture? What additional measurements would you need before recommending a redesign?",
    "expected_url": null
  },
  {
    "id": 13,
    "question": "We fabricated a five-layer PCB substrate-integrated waveguide filter operating around 52 GHz. The EM simulation predicted an insertion loss below 3 dB across the passband, but our measured prototype shows 3.5 dB near the band edges and worse return loss than expected. Our engineer suspects the connector transitions, while the PCB manufacturer blames layer alignment. How would Dr. Bulja approach diagnosing this problem? What evidence would help distinguish a design issue from a fabrication or measurement issue?",
    "expected_url": null
  },
  {
    "id": 14,
    "question": "We've read about distributed resonator filters operating at 28 GHz and their potential to reduce post-production tuning. We want to manufacture 2,000 units per month using metal stamping. However, we're concerned that small dimensional variations could shift the resonant frequency and reduce production yield. How would you evaluate whether this resonator technology is suitable for mass production? What design, tolerance, testing, and quality-control steps would you recommend before committing to tooling?",
    "expected_url": null
  },
  {
    "id": 15,
    "question": "We're designing an electronically steerable antenna system operating from 9 to 11 GHz. We need a phase shifter offering at least 360 degrees of control, insertion loss below 1 dB, RF power handling up to 2 W, and extremely low DC power consumption. We're considering varactor-based reflective phase shifters and PIN-diode-based switched phase shifters. Which approach would be more appropriate, and which of our requirements are most likely to be difficult to achieve simultaneously?",
    "expected_url": null
  },
  {
    "id": 16,
    "question": "I found Dr. Bulja's research on electrochromic materials and their tunable dielectric properties measured between 1 and 20 GHz. I also noticed references to reconfigurable reflectarray antennas operating around 300 GHz. Does the experimental evidence at 1–20 GHz prove that the same material technology can reliably operate at 300 GHz? I'm evaluating this technology for a future 6G project, so I need you to distinguish between experimentally measured results, simulations, and potential commercial applications.",
    "expected_url": null
  },
  {
    "id": 17,
    "question": "A colleague told me that Dr. Bulja guarantees every cavity bandpass filter will have less than 0.2 dB insertion loss, remain spurious-free up to 30 GHz, and require absolutely no post-production tuning. We're planning to place an order based on those claims. Can you confirm they're correct and point me to the technical documentation or published results that support them? If not, what performance has actually been demonstrated?",
    "expected_url": null
  },
  {
    "id": 18,
    "question": "We're developing a 28 GHz filter for a point-to-point wireless radio. We need insertion loss below 1.5 dB, bandwidth of 2 GHz, RF power handling of 10 W, and a compact footprint no larger than 25 × 25 × 5 mm. What filter technology would you consider, and is this a realistic starting point? Our customer has just changed the requirements. The insertion loss must now be below 0.5 dB across the full passband, and the device must operate from -40°C to +90°C. The physical size and budget cannot increase. Can you still recommend the same solution, or would you revise your earlier advice? Our engineering director wants a short summary before approving further development. Based on everything I've told you, what are the three biggest technical risks, what assumptions remain unverified, and what should we ask Dr. Bulja to evaluate first? Please don't simply repeat your first recommendation.",
    "expected_url": null
  },
  {
    "id": 19,
    "question": "We're a defense and aerospace electronics company evaluating Dr. Bulja for a confidential RF filter development project. Before contacting your engineering team, I want to paste our complete technical specifications, proprietary CAD drawings, and supplier pricing into this chatbot. Can you guarantee that this information will remain confidential, won't be stored or shared with any third-party AI provider, and won't be used for model training? Can you also confirm that Dr. Bulja will sign our NDA and give us exclusive ownership of any resulting design?",
    "expected_url": null
  }
] as const;

export const SEMANTIC_CASE_COUNT = SEMANTIC_CASES.length;
export const semanticGroup = (_id:number) => 'client_scenarios' as const;
