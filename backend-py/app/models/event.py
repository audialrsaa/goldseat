from app.extensions import db


class Event(db.Model):
    __tablename__ = "events"
    __table_args__ = (
        db.Index("idx_events_artist_id", "artist_id"),
        db.Index("idx_events_category_id", "category_id"),
        db.Index("idx_events_created_by", "created_by"),
        db.Index("idx_events_venue_id", "venue_id"),
    )

    # ==========================
    # PRIMARY KEY
    # ==========================

    id = db.Column(db.BigInteger, primary_key=True)

    # ==========================
    # FOREIGN KEYS
    # ==========================

    artist_id = db.Column(
        db.BigInteger,
        db.ForeignKey("artists.id"),
        nullable=False
    )

    venue_id = db.Column(
        db.BigInteger,
        db.ForeignKey("venues.id"),
        nullable=False
    )

    category_id = db.Column(
        db.BigInteger,
        db.ForeignKey("event_categories.id"),
        nullable=False
    )

    # ==========================
    # EVENT INFORMATION
    # ==========================

    title = db.Column(db.String(200), nullable=False)
    slug = db.Column(db.String(220), unique=True, nullable=False)
    description = db.Column(db.Text, nullable=True)
    rules = db.Column(db.Text, nullable=True)
    faq = db.Column(db.Text, nullable=True)

    # ==========================
    # EVENT IMAGES
    # ==========================

    poster = db.Column(db.String(255), nullable=True)
    banner = db.Column(db.String(255), nullable=True)

    # ==========================
    # DATE & TIME
    # ==========================

    event_date = db.Column(db.Date, nullable=False)
    start_time = db.Column(db.Time, nullable=False)
    end_time = db.Column(db.Time, nullable=True)

    # ==========================
    # AGE LIMIT
    # ==========================

    min_age = db.Column(db.SmallInteger, nullable=True)

    # ==========================
    # TERMS & CONDITIONS
    # ==========================

    terms_url = db.Column(db.String(255), nullable=True)

    # ==========================
    # PUBLISH STATUS
    # ==========================

    publish_status = db.Column(
        db.String(20),
        nullable=False,
        default="draft"
    )

    # ==========================
    # EVENT OWNER
    # ==========================

    created_by = db.Column(
        db.BigInteger,
        db.ForeignKey("users.id"),
        nullable=False
    )

    # ==========================
    # TIMESTAMPS
    # ==========================

    created_at = db.Column(
        db.DateTime,
        server_default=db.func.now()
    )
    updated_at = db.Column(
        db.DateTime,
        server_default=db.func.now(),
        onupdate=db.func.now()
    )

    # ==========================
    # RELATIONSHIPS
    # ==========================

    category = db.relationship(
        "EventCategory",
        backref="events"
    )

    creator = db.relationship(
        "User",
        foreign_keys=[created_by],
        backref="created_events"
    )

    # ==========================
    # TO DICT
    # ==========================

    def to_dict(self):
        # Kategori
        category_name = None
        category_slug = None
        try:
            cat = getattr(self, "category", None)
            if cat is not None:
                category_name = getattr(cat, "name", None)
                category_slug = getattr(cat, "slug", None)
        except Exception:
            pass

        # Venue: coba relasi event.venue, fallback query Venue
        venue_name = None
        try:
            venue = getattr(self, "venue", None)
            if isinstance(venue, str):
                venue_name = venue
            elif venue is not None:
                venue_name = getattr(venue, "name", None)
        except Exception:
            pass

        if not venue_name and getattr(self, "venue_id", None):
            try:
                from app.models.venue import Venue
                v = db.session.get(Venue, self.venue_id)
                if v:
                    venue_name = getattr(v, "name", None)
            except Exception:
                pass

        # Artist: coba relasi event.artist, fallback query Artist
        artist_name = None
        try:
            artist = getattr(self, "artist", None)
            if isinstance(artist, str):
                artist_name = artist
            elif artist is not None:
                artist_name = getattr(artist, "name", None)
        except Exception:
            pass

        if not artist_name and getattr(self, "artist_id", None):
            try:
                from app.models.artist import Artist
                a = db.session.get(Artist, self.artist_id)
                if a:
                    artist_name = getattr(a, "name", None)
            except Exception:
                pass

        return {
            "id": self.id,

            "artist_id": self.artist_id,
            "artist_name": artist_name,

            "venue_id": self.venue_id,
            "venue": venue_name,

            "category_id": self.category_id,
            "category_name": category_name,
            "category_slug": category_slug,

            "title": self.title,
            "slug": self.slug,

            "description": self.description,
            "rules": self.rules,
            "faq": self.faq,

            "poster": self.poster,
            "banner": self.banner,

            "event_date": (
                self.event_date.isoformat()
                if self.event_date
                else None
            ),

            "start_time": (
                self.start_time.strftime("%H:%M:%S")
                if self.start_time
                else None
            ),

            "end_time": (
                self.end_time.strftime("%H:%M:%S")
                if self.end_time
                else None
            ),

            "min_age": self.min_age,

            "terms_url": self.terms_url,

            "publish_status": self.publish_status,

            "created_by": self.created_by,

            "created_at": (
                self.created_at.isoformat()
                if self.created_at
                else None
            ),
            "updated_at": (
                self.updated_at.isoformat()
                if self.updated_at
                else None
            ),
        }