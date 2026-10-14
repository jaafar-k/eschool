import 'package:flutter/material.dart';

const _lightLum = 0.55;
const _ink = Color(0xFF152028);

bool isLightColor(Color c) => c.computeLuminance() > _lightLum;

/// Label/icon on a brand-filled surface (button, FAB).
Color onBrandFill(Color fill) => isLightColor(fill) ? _ink : Colors.white;

/// Darker companion when [brand] is too light for text on white/surface.
Color deepFromBrand(Color brand) {
  if (!isLightColor(brand)) {
    return Color.from(
      alpha: brand.a,
      red: brand.r * 0.75,
      green: brand.g * 0.75,
      blue: brand.b * 0.75,
    );
  }
  return Color.from(
    alpha: brand.a,
    red: (brand.r * 0.35 + 20 / 255).clamp(0.0, 1.0),
    green: (brand.g * 0.42 + 28 / 255).clamp(0.0, 1.0),
    blue: (brand.b * 0.28 + 16 / 255).clamp(0.0, 1.0),
  );
}

/// Brand color safe for text/icons on light surfaces.
Color brandFg(Color brand) => isLightColor(brand) ? deepFromBrand(brand) : brand;
