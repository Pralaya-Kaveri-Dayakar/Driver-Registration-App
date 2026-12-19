"""Domain enumerations for driver registration, verification, and admin workflows."""

from enum import Enum


class UserRole(str, Enum):
    DRIVER = "driver"
    ADMIN = "admin"


class Gender(str, Enum):
    MALE = "male"
    FEMALE = "female"
    OTHER = "other"
    PREFER_NOT_TO_SAY = "prefer_not_to_say"


class IDProofType(str, Enum):
    AADHAAR = "aadhaar"
    PAN = "pan"
    VOTER_ID = "voter_id"
    PASSPORT = "passport"


class VerificationStatus(str, Enum):
    NOT_SUBMITTED = "not_submitted"
    PENDING = "pending"
    UNDER_REVIEW = "under_review"
    VERIFIED = "verified"
    REJECTED = "rejected"


class RegistrationStatus(str, Enum):
    DRAFT = "draft"
    IN_PROGRESS = "in_progress"
    PENDING_VERIFICATION = "pending_verification"
    UNDER_REVIEW = "under_review"
    APPROVED = "approved"
    REJECTED = "rejected"


class AccountStatus(str, Enum):
    NOT_ACTIVATED = "not_activated"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    INACTIVE = "inactive"


class VehicleOwnership(str, Enum):
    OWN = "own"
    RENTAL = "rental"
    COMPANY_PROVIDED = "company_provided"


class VehicleType(str, Enum):
    CAR = "car"
    BIKE = "bike"
    AUTO = "auto"
    VAN = "van"
    TRUCK = "truck"


class FuelType(str, Enum):
    PETROL = "petrol"
    DIESEL = "diesel"
    EV = "ev"
    CNG = "cng"
    HYBRID = "hybrid"


class WorkingType(str, Enum):
    FULL_TIME = "full_time"
    PART_TIME = "part_time"


class PreferredShift(str, Enum):
    MORNING = "morning"
    AFTERNOON = "afternoon"
    NIGHT = "night"
    FLEXIBLE = "flexible"


class PreferredService(str, Enum):
    PASSENGER = "passenger"
    DELIVERY = "delivery"
    LOGISTICS = "logistics"


class ReviewSection(str, Enum):
    KYC = "kyc"
    LICENSE = "license"
    VEHICLE = "vehicle"
    BANK = "bank"
    DRIVER_APPROVAL = "driver_approval"
