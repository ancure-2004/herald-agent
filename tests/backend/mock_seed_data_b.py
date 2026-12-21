from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List


def get_leads(now: datetime) -> List[Dict[str, Any]]:
    return [
            # 7. Approved & Outbox / Queued (Stage 3)
            {
                "slug": "cosmodent-implant-centre-cp",
                "name": "Cosmodent Implant Centre",
                "doctor_name": "Dr. Neha Aggarwal",
                "locality": "Connaught Place",
                "city": "Central Delhi",
                "address": "B-22, Inner Circle, Connaught Place, New Delhi 110001",
                "primary_phone": "+919811667788",
                "instagram_handle": "cosmodentcp",
                "stage_slug": "queued",
                "status": "DEMO_READY",
                "automation_enabled": True,
                "needs_followup": False,
                "next_action": "Review queue priority before evening dispatch batch",
                "due_offset_hours": 2,
                "ai_fields": {
                    "multi_doctor_or_implant_center": True,
                    "has_active_instagram_reels": False,
                    "primary_specialty": "Oral & Maxillofacial Surgery",
                },
                "custom_fields": {
                    "degrees": "BDS, MDS (Oral Surgery)",
                    "consultation_fee": "Rs. 750",
                    "operating_hours": "Mon-Sat 10:00 AM - 08:00 PM",
                },
                "what_changed": "Operator reviewed walkthrough video and approved WhatsApp initial pitch dispatch.",
                "facts": [
                    ("google_rating", "4.8★", "Google Maps", True),
                    ("review_count", "165 reviews", "Google Maps", True),
                    ("doctor_name", "Dr. Neha Aggarwal (BDS, MDS Oral Surgery)", "Practo", True),
                    ("website_check", "No website found", "Google Search", True),
                ],
                "events": [],
                "messages": [
                    (
                        "whatsapp",
                        "outbound",
                        "Namaste Dr. Neha Ji! Here are 3 custom website previews for Cosmodent: http://localhost:3001/demo/cosmodent-implant-centre-cp",
                        "initial_pitch",
                        "queued",
                    )
                ],
                "outbox_items": [
                    {
                        "channel": "whatsapp",
                        "text": "Namaste Dr. Neha Ji! Here are 3 custom website previews for Cosmodent: http://localhost:3001/demo/cosmodent-implant-centre-cp",
                        "step_tag": "initial_pitch",
                        "status": "queued",
                    }
                ],
            },
            # 8. Pitch Sent / Contacted (Stage 4)
            {
                "slug": "clove-free-family-dental-punjabi-bagh",
                "name": "Clove-Free Family Dental",
                "doctor_name": "Dr. Harpreet Singh",
                "locality": "Punjabi Bagh",
                "city": "West Delhi",
                "address": "Plot 19, Club Road, Punjabi Bagh West, New Delhi 110026",
                "primary_phone": "+919811778899",
                "instagram_handle": "familydentalpb",
                "stage_slug": "contacted",
                "status": "CONTACTED",
                "automation_enabled": True,
                "needs_followup": True,
                "next_action": "Send Day 3 follow-up on design preferences",
                "due_offset_hours": 4,
                "ai_fields": {
                    "multi_doctor_or_implant_center": False,
                    "has_active_instagram_reels": True,
                    "primary_specialty": "Orthodontics",
                },
                "custom_fields": {
                    "degrees": "BDS, MDS (Ortho)",
                    "consultation_fee": "Rs. 500",
                    "operating_hours": "Mon-Sat 10:00 AM - 08:00 PM",
                },
                "what_changed": "Pitch sent 3 days ago via WhatsApp. No reply yet. Flagged for follow-up.",
                "facts": [
                    ("google_rating", "4.8★", "Google Maps", True),
                    ("review_count", "138 reviews", "Google Maps", True),
                    ("doctor_name", "Dr. Harpreet Singh (BDS, MDS Ortho)", "Practo", True),
                    ("website_check", "No domain registered", "Google Search", True),
                ],
                "events": [],
                "messages": [
                    (
                        "whatsapp",
                        "outbound",
                        "Namaste Dr. Harpreet Ji! We noticed Family Dental has 138 great reviews on Google Maps without an official website. We crafted 3 live mobile previews for your clinic: http://localhost:3001/demo/clove-free-family-dental-punjabi-bagh",
                        "initial_pitch",
                        "sent",
                    )
                ],
            },
            # 9. Pitch Sent / Contacted (Stage 4)
            {
                "slug": "the-dental-lounge-vasant-vihar",
                "name": "The Dental Lounge",
                "doctor_name": "Dr. Alok Sen",
                "locality": "Vasant Vihar",
                "city": "South Delhi",
                "address": "Basement 2, Vasant Vihar Community Centre, New Delhi 110057",
                "primary_phone": "+919811889900",
                "instagram_handle": "dentalloungevv",
                "stage_slug": "contacted",
                "status": "CONTACTED",
                "automation_enabled": True,
                "needs_followup": True,
                "next_action": "Call clinic coordinator to check if Dr. Sen reviewed WhatsApp demo",
                "due_offset_hours": 5,
                "ai_fields": {
                    "multi_doctor_or_implant_center": True,
                    "has_active_instagram_reels": False,
                    "primary_specialty": "Endodontics",
                },
                "custom_fields": {
                    "degrees": "BDS, MDS (Endodontics)",
                    "consultation_fee": "Rs. 700",
                    "operating_hours": "Mon-Sat 11:00 AM - 07:30 PM",
                },
                "what_changed": "Pitch sent 4 days ago. Follow-up required.",
                "facts": [
                    ("google_rating", "4.9★", "Google Maps", True),
                    ("review_count", "175 reviews", "Google Maps", True),
                    ("doctor_name", "Dr. Alok Sen (MDS Endodontics)", "Practo", True),
                    ("website_check", "No domain registered", "Google Search", True),
                ],
                "events": [],
                "messages": [
                    (
                        "whatsapp",
                        "outbound",
                        "Namaste Dr. Sen Ji! Here is your custom dental website showcase for The Dental Lounge: http://localhost:3001/demo/the-dental-lounge-vasant-vihar",
                        "initial_pitch",
                        "sent",
                    )
                ],
            },
            # 10. Pitch Sent / Contacted (Stage 4)
            {
                "slug": "sparkle-dental-hub-saket",
                "name": "Sparkle Dental Hub",
                "doctor_name": "Dr. Sunita Batra",
                "locality": "Saket",
                "city": "South Delhi",
                "address": "F-14, Press Enclave Road, Saket, New Delhi 110017",
                "primary_phone": "+919811990011",
                "instagram_handle": "sparkledentalsaket",
                "stage_slug": "contacted",
                "status": "CONTACTED",
                "automation_enabled": True,
                "needs_followup": False,
                "next_action": "Monitor link clicks before scheduling Day 3 check-in",
                "due_offset_hours": 12,
                "ai_fields": {
                    "multi_doctor_or_implant_center": False,
                    "has_active_instagram_reels": False,
                    "primary_specialty": "General Dentistry",
                },
                "custom_fields": {
                    "degrees": "BDS",
                    "consultation_fee": "Rs. 450",
                    "operating_hours": "Mon-Sat 10:00 AM - 08:00 PM",
                },
                "what_changed": "WhatsApp pitch sent yesterday. Awaiting doctor engagement.",
                "facts": [
                    ("google_rating", "4.7★", "Google Maps", True),
                    ("review_count", "92 reviews", "Google Maps", True),
                    ("doctor_name", "Dr. Sunita Batra (BDS)", "Google Maps", True),
                    ("website_check", "No domain found", "Google Search", True),
                ],
                "events": [],
                "messages": [
                    (
                        "whatsapp",
                        "outbound",
                        "Namaste Dr. Sunita Ji! Built 3 custom designs for Sparkle Dental Hub: http://localhost:3001/demo/sparkle-dental-hub-saket",
                        "initial_pitch",
                        "sent",
                    )
                ],
            },
            # 11. Viewed Demo / Hot Intent (Stage 5)
            {
                "slug": "prime-dental-care-tilak-nagar",
                "name": "Prime Dental Care & Implant Studio",
                "doctor_name": "Dr. Vikas Sharma",
                "locality": "Tilak Nagar",
                "city": "West Delhi",
                "address": "12/4, Old Market Road, Tilak Nagar, New Delhi 110018",
                "primary_phone": "+919811445566",
                "instagram_handle": "primedentaltilak",
                "stage_slug": "viewed_demo",
                "status": "CONTACTED",
                "automation_enabled": True,
                "needs_followup": False,
                "next_action": "Doctor viewed Premium design for 82s. Send follow-up addressing custom domain setup.",
                "due_offset_hours": 4,
                "ai_fields": {
                    "multi_doctor_or_implant_center": True,
                    "has_active_instagram_reels": False,
                    "primary_specialty": "Implantology & Periodontics",
                },
                "custom_fields": {
                    "degrees": "BDS, MDS (Periodontics)",
                    "consultation_fee": "Rs. 500",
                    "operating_hours": "Mon-Sat 10:00 AM - 08:30 PM",
                },
                "what_changed": "Doctor clicked demo link from WhatsApp pitch (iPhone). Dwell: 82s. Selected 'Premium' layout.",
                "facts": [
                    ("google_rating", "4.7★", "Google Maps", True),
                    ("review_count", "98 reviews", "Google Maps", True),
                    ("doctor_name", "Dr. Vikas Sharma (MDS)", "Google Maps", True),
                    ("website_check", "No website found", "Serper", True),
                ],
                "events": [
                    ("page_view", "hero", "", 82),
                    ("design_choice", "switcher", "premium", 82),
                ],
                "messages": [
                    (
                        "whatsapp",
                        "outbound",
                        "Namaste Dr. Vikas Ji! Built 3 custom demo designs for Prime Dental Care: http://localhost:3001/demo/prime-dental-care-tilak-nagar",
                        "initial_pitch",
                        "sent",
                    )
                ],
            },
    ]
