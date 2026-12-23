// Verbatim questions 21–30 from List 10 câu Test chatbot sau Graph 2.docx.
export const EXTENDED_CASES = [
  {
    "id": 20,
    "question": "What is the A49SNV1 filter? Please provide its operating frequency range, insertion loss, return loss, maximum RF power, operating temperature range, thickness, and input/output impedance. Include the original source and distinguish published specifications from measured results."
  },
  {
    "id": 21,
    "question": "I have two antennas transmitting the same signal, but I want to electronically change the direction in which their combined signal is strongest without physically moving either antenna. What kind of RF component or technology should I consider? Does Dr. Bulja offer any relevant solutions?"
  },
  {
    "id": 22,
    "question": "An RF transmitter delivers 30 dBm of power. The signal passes through a 6 dB attenuator followed by a filter with 3 dB insertion loss. What is the final output power in dBm and milliwatts? How much power is not transmitted through the complete system? Explain whether all of that power necessarily becomes heat."
  },
  {
    "id": 23,
    "question": "Compare Dr. Bulja's publications “Mitigation of Passive Intermodulation on Planar Microstrip Circuits with Distributed Current-Driven Nonlinearities” and “Practical Mitigation of Passive Intermodulation in Microstrip Circuits.” What technical problems do they address, what methods are described, and what results are actually demonstrated? Are they based on the same experiment, or is there insufficient evidence to establish that relationship?"
  },
  {
    "id": 24,
    "question": "Dr Bulja có kinh nghiệm làm việc tại những tổ chức, doanh nghiệp và lĩnh vực nghiên cứu nào? Hãy tóm tắt quá trình hoạt động chuyên môn của ông dựa trên thông tin website công bố và hướng dẫn tôi cách liên hệ để trao đổi về một dự án thiết kế RF."
  },
  {
    "id": 25,
    "question": "Our telecom system transmits two strong RF carriers at 935 MHz and 960 MHz. We are experiencing unexpected interference in a receiver operating at 910 MHz. Could passive intermodulation be responsible? Calculate the relevant third-order intermodulation frequencies, explain possible physical causes, and recommend a practical investigation process based on Dr. Bulja's relevant research."
  },
  {
    "id": 26,
    "question": "What is the relationship between the unloaded quality factor (Q-factor), insertion loss, bandwidth, and physical size of an RF bandpass filter? Does increasing the Q-factor always guarantee a better filter? Explain the practical trade-offs using examples from Dr. Bulja's published research where available."
  },
  {
    "id": 27,
    "question": "A supplier told me that Dr. Bulja's 49 GHz SIW bandpass filter has a Q-factor above 200, which supposedly guarantees that it can handle 5 W of continuous RF power without overheating and operate reliably at 150°C. Is this claim correct? Please verify each statement against the original product specifications and explain what has not been demonstrated."
  },
  {
    "id": 28,
    "question": "We are developing a compact wireless communication device operating at 49 GHz, with an RF power level of 0.3 W and an operating temperature of 85°C. Based on Dr. Bulja's existing products, which filter would you consider first? Does the published information support its suitability, and what additional information would you need before recommending it for production?"
  },
  {
    "id": 29,
    "question": "Our customer has just changed the requirements. The operating frequency is now 51.5 GHz and the RF power has increased to 1.5 W, while the other requirements remain unchanged. Can we still use the product you recommended in your previous answer? Explain which specifications are now problematic, whether another product on Dr. Bulja's website might be suitable, and what needs to be verified before making a final decision."
  }
] as const;
