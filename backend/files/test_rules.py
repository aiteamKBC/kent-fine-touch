"""Image type rules (files/images.py). files/tests.py SniffTests covers PNG/JPEG/WebP/SVG and
heic-vs-avif; these are the remaining cases."""

from django.test import SimpleTestCase

from .images import is_heic, sniff


def ftyp(brand):
    return bytes([0, 0, 0, 0x18]) + b"ftyp" + brand.encode("latin-1")


class SniffRules(SimpleTestCase):
    def test_type_comes_from_the_content(self):
        # TS: "file type comes from the content, not the name"
        self.assertEqual(sniff(bytes([0xFF, 0xD8, 0xFF, 0xE0])), "jpg")
        self.assertEqual(sniff(bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A])), "png")
        self.assertEqual(sniff(b"RIFF\0\0\0\0WEBPVP8 "), "webp")
        self.assertIsNone(sniff(b"GIF89a"))
        self.assertIsNone(sniff(b""))

    def test_iphone_heic_but_not_avif(self):
        # TS: "iPhone HEIC photos are recognised by content; AVIF is not"
        for brand in ("heic", "heix", "mif1", "msf1", "hevc"):
            self.assertTrue(is_heic(ftyp(brand)), brand)
        self.assertFalse(is_heic(ftyp("avif")))
        self.assertFalse(is_heic(bytes([0xFF, 0xD8, 0xFF, 0xE0])))
        self.assertFalse(is_heic(bytes(4)))
