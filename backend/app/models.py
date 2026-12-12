"""Core data shapes (CLAUDE.md) + LLM output schemas."""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

Platform = Literal["foodpanda", "google_maps", "tripadvisor", "website", "instagram", "facebook", "blog", "other"]
ComplaintType = Literal["kitchen", "delivery", "service", "price", "other"]


class Source(BaseModel):
    id: str
    platform: str
    url: str
    title: str = ""
    branch: Optional[str] = None
    confirmed: bool = False
    supported: bool = True
    note: str = ""
    rating: Optional[float] = None
    review_count: Optional[str] = None


class Review(BaseModel):
    id: str
    platform: str
    source_url: str
    branch: Optional[str] = None
    date: Optional[str] = None
    rating: Optional[float] = None
    text: str
    author: Optional[str] = None


class MenuItem(BaseModel):
    brand: str
    name: str
    price_pkr: Optional[int] = None
    category: str = ""
    description: str = ""
    position: int = 0
    platform: str = "foodpanda"
    in_deal: bool = False
    branch: Optional[str] = None


# ---------- LLM schemas ----------
class InsightOut(BaseModel):
    review_id: str
    dish: Optional[str] = Field(None, description="Canonical dish/menu item name, e.g. 'Truffle Burger'. null if none.")
    topic: str = Field(description="Short topic, e.g. 'taste', 'portion size', 'late delivery', 'cold food', 'staff behaviour', 'price'")
    sentiment: Literal["positive", "negative", "neutral"]
    complaint_type: ComplaintType = Field(description="Where the root cause lives. kitchen=taste/quality/freshness/portion/recipe; delivery=rider, late, cold or soggy on arrival, spilled, wrong address; service=staff/branch/order handling; price=value for money; other")
    quote: str = Field(description="The exact phrase from the review (original language, Roman Urdu kept as is) supporting this insight")
    relevant_to_focus: bool = Field(False, description="True only if a focus is given and this insight is about it")


class InsightBatch(BaseModel):
    insights: list[InsightOut]


class RelevantIds(BaseModel):
    review_ids: list[str] = Field(description="ids of reviews that are about the focus")


class ExtractedReview(BaseModel):
    author: Optional[str] = None
    date: Optional[str] = None
    rating: Optional[float] = None
    text: str


class ExtractedReviews(BaseModel):
    reviews: list[ExtractedReview]


class ExtractedMenuItem(BaseModel):
    name: str
    price_pkr: Optional[int] = Field(default=None, description="Price in PKR as a whole number, or null if the page shows none")
    category: str = ""
    is_deal: bool = Field(default=False, description="True for deals, combos, bundles and promotions")


class ExtractedMenu(BaseModel):
    items: list[ExtractedMenuItem]


class CompetitorPick(BaseModel):
    name: str
    reason: str = Field(description="One line: why this is a direct rival (cuisine, area, price band, rating)")


class CompetitorPicks(BaseModel):
    competitors: list[CompetitorPick]


class Gap(BaseModel):
    competitor: str
    dimension: str = Field(description="price | portion | deals | menu placement | rating | delivery | taste | variety")
    finding: str = Field(description="Concrete, numeric where possible: 'Their zinger is Rs 150 cheaper and sits in a family deal'")
    evidence: str


class Gaps(BaseModel):
    gaps: list[Gap]
    summary: str


class Fix(BaseModel):
    title: str
    why: str = Field(description="The problem, with numbers from the data")
    how: str = Field(description="Concrete action the owner can take this week")
    impact: Literal["high", "medium", "low"]
    evidence: list[str] = Field(description="1-3 original review quotes or data points")


class DraftReply(BaseModel):
    review_id: str
    review_quote: str
    reply: str = Field(description="Warm, specific reply in the reviewer's language/style (Roman Urdu if they used it). No generic templates.")


class RankedReason(BaseModel):
    reason: str
    confidence: Literal["high", "medium", "low"]
    evidence: list[str]


class ReportOut(BaseModel):
    headline: str = Field(description="One punchy sentence, e.g. 'Your delivery is the problem, not your kitchen.'")
    diagnosis: str = Field(description="2-4 sentences explaining kitchen vs delivery vs service, with numbers")
    fixes: list[Fix] = Field(description="Exactly 3 fixes, highest impact first")
    draft_replies: list[DraftReply] = Field(description="Replies to up to 3 of the worst reviews")
    ranked_reasons: list[RankedReason] = Field(default_factory=list, description="Focused mode only: ranked reasons with evidence. Empty in overall mode.")
