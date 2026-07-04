export interface QuoteData {
  vehicleMake: string;
  vehicleYear: string;
  coverageLevel: "basic" | "standard" | "premium";
}

export interface DetailsData {
  fullName: string;
  email: string;
  dateOfBirth: string;
  aadhaarNumber: string;
}

export interface PaymentData {
  cardNumber: string;
  expiry: string;
  cvv: string;
}

export interface WizardState {
  step: "quote" | "details" | "payment" | "submit";
  quote: QuoteData;
  details: DetailsData;
  payment: PaymentData;
}

export type BugMode = "500" | "timeout" | "crash" | null;
