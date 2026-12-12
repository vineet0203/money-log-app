import React, { useEffect } from "react";
import {
  View,
  Text,
  Image,
  useWindowDimensions,
  StyleSheet,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withRepeat,
  withSequence,
  withTiming,
  withDelay,
} from "react-native-reanimated";

function PulseDot({ delay }: { delay: number }) {
  const opacity = useSharedValue(0.25);

  useEffect(() => {
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420 }),
          withTiming(0.25, { duration: 420 })
        ),
        -1,
        false
      )
    );
  }, [delay, opacity]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <Animated.View
      style={[
        {
          width: 6,
          height: 6,
          borderRadius: 3,
          backgroundColor: "#159A1D",
          marginHorizontal: 3,
        },
        dotStyle,
      ]}
    />
  );
}

function AnimatedChartBar({ height, delay }: { height: number; delay: number }) {
  const scaleY = useSharedValue(0);

  useEffect(() => {
    scaleY.value = withDelay(
      delay,
      withSpring(1, { damping: 12, stiffness: 160 })
    );
  }, [delay, scaleY]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: (height * (1 - scaleY.value)) / 2 },
      { scaleY: scaleY.value },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          width: 3.5,
          height,
          borderRadius: 2,
          backgroundColor: "#15803D",
          marginHorizontal: 1.5,
        },
        barStyle,
      ]}
    />
  );
}

export default function SplashScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const iconScale = useSharedValue(0.5);
  const iconOpacity = useSharedValue(0);
  const iconRotate = useSharedValue(-10);

  const wordmarkX = useSharedValue(18);
  const wordmarkOpacity = useSharedValue(0);

  const lineScale = useSharedValue(0);

  useEffect(() => {
    iconOpacity.value = withTiming(1, { duration: 320 });
    iconScale.value = withSpring(1, { damping: 13, stiffness: 140, mass: 0.8 });
    iconRotate.value = withSpring(0, { damping: 14, stiffness: 120 });

    wordmarkOpacity.value = withDelay(180, withTiming(1, { duration: 380 }));
    wordmarkX.value = withDelay(
      180,
      withSpring(0, { damping: 16, stiffness: 130 })
    );

    lineScale.value = withDelay(
      520,
      withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) })
    );
  }, [iconOpacity, iconScale, iconRotate, wordmarkOpacity, wordmarkX, lineScale]);

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    opacity: iconOpacity.value,
    transform: [
      { scale: iconScale.value },
      { rotate: `${iconRotate.value}deg` },
    ],
  }));

  const wordmarkAnimatedStyle = useAnimatedStyle(() => ({
    opacity: wordmarkOpacity.value,
    transform: [{ translateX: wordmarkX.value }],
  }));

  const lineAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: lineScale.value }],
    opacity: lineScale.value,
  }));

  const contentWidth = Math.min(width * 0.84, 330);
  const iconSize = Math.round(contentWidth * 0.165);
  const textWidth = Math.round(contentWidth * 0.66);
  const textHeight = Math.round(textWidth / 5.118);

  return (
    <View style={styles.container}>
      {/* Light Theme Background Gradient */}
      <LinearGradient
        colors={["#FFFFFF", "#F8FAFC", "#F0FDF4"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Atmospheric Soft Emerald Depth Orbs */}
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: width * 1.5,
          height: width * 1.5,
          borderRadius: (width * 1.5) / 2,
          backgroundColor: "rgba(21, 154, 29, 0.04)",
          top: -width * 0.85,
          right: -width * 0.45,
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          width: width * 1.3,
          height: width * 1.3,
          borderRadius: (width * 1.3) / 2,
          backgroundColor: "rgba(21, 154, 29, 0.03)",
          bottom: -width * 0.7,
          left: -width * 0.4,
        }}
      />

      {/* Main Center Content: Broken-out Animated Brand Stack */}
      <View className="flex-1 items-center justify-center px-6">
        {/* Row 1: [m] Icon + moneylog™ Wordmark */}
        <View
          className="flex-row items-center justify-center"
          style={{ gap: 10 }}
        >
          <Animated.View style={iconAnimatedStyle}>
            <Image
              source={require("../../assets/images/logo.png")}
              style={{ width: iconSize, height: iconSize }}
              resizeMode="contain"
              tintColor="#159A1D"
              accessible
              accessibilityLabel="moneylog icon"
            />
          </Animated.View>

          <Animated.View style={wordmarkAnimatedStyle}>
            <Image
              source={require("../../assets/images/logo_text.png")}
              style={{ width: textWidth, height: textHeight }}
              resizeMode="contain"
              tintColor="#159A1D"
              accessible
              accessibilityLabel="moneylog"
            />
          </Animated.View>
        </View>

        {/* Row 2: Tagline */}
        <Animated.Text
          entering={FadeInDown.delay(360).duration(420)}
          className="text-center text-[11.5px] font-bold mt-3.5 tracking-tight"
          style={{ color: "#15803D", maxWidth: contentWidth }}
        >
          Track Income & Expenses, Manage Business Sales & Purchases — All in One Place
        </Animated.Text>

        {/* Row 3: Animated Divider Lines + Growing 3-Bar Chart */}
        <View
          className="flex-row items-center justify-center mt-2.5"
          style={{ width: contentWidth * 0.78 }}
        >
          <Animated.View
            style={[
              {
                flex: 1,
                height: 1.5,
                backgroundColor: "#15803D",
                borderRadius: 1,
              },
              lineAnimatedStyle,
            ]}
          />
          <View className="flex-row items-end mx-2.5" style={{ height: 14 }}>
            <AnimatedChartBar height={6} delay={520} />
            <AnimatedChartBar height={10} delay={620} />
            <AnimatedChartBar height={14} delay={720} />
          </View>
          <Animated.View
            style={[
              {
                flex: 1,
                height: 1.5,
                backgroundColor: "#15803D",
                borderRadius: 1,
              },
              lineAnimatedStyle,
            ]}
          />
        </View>
      </View>

      {/* Footer Branding & Loading Dots */}
      <Animated.View
        entering={FadeIn.delay(500).duration(500)}
        className="items-center pb-10"
        style={{ paddingBottom: Math.max(insets.bottom, 12) + 24 }}
      >
        <View className="flex-row items-center justify-center mb-3">
          <PulseDot delay={0} />
          <PulseDot delay={180} />
          <PulseDot delay={360} />
        </View>
        <Text className="text-[10px] font-bold text-slate-400 tracking-[0.22em] uppercase">
          Personal Wealth Platform
        </Text>
      </Animated.View>

      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
});
