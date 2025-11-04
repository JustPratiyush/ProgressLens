import { NextResponse } from "next/server";
import { connectDB } from "@/lib/database/connections/mongodb";
import Student from "@/lib/database/models/student";

export async function POST(req: Request) {
  try {
    const { predictions, rows } = await req.json();

    if (!predictions || !Array.isArray(predictions)) {
      return NextResponse.json(
        { error: "Invalid predictions data" },
        { status: 400 }
      );
    }

    await connectDB();

    let updated = 0;
    const errors: string[] = [];

    // Get all students to match with predictions
    const students = await Student.find().lean();

    for (const [index, prediction] of predictions.entries()) {
      try {
        // Find corresponding student (by index since rows match)
        const student = students[index];

        if (!student) {
          errors.push(`No student found for prediction ${index}`);
          continue;
        }

        // Calculate new risk score based on neural network prediction
        const dropoutProb = prediction.probabilities["Dropout"] || 0;
        const enrolledProb = prediction.probabilities["Enrolled"] || 0;

        // Convert dropout probability to risk score (0-100)
        const neuralRiskScore = Math.round(dropoutProb * 100);

        // Determine risk level from dropout probability
        let riskLevel: "safe" | "warning" | "critical";
        if (dropoutProb >= 0.7) {
          riskLevel = "critical";
        } else if (dropoutProb >= 0.4) {
          riskLevel = "warning";
        } else {
          riskLevel = "safe";
        }

        // Update student with neural network prediction AND updated risk metrics
        const updateData = {
          // Update risk metrics based on neural network
          riskLevel,
          riskScore: neuralRiskScore,

          // Store neural network prediction details
          neuralNetworkPrediction: {
            predictedClass: prediction.predicted_class,
            confidence: prediction.confidence,
            probabilities: prediction.probabilities,
            riskLevel: prediction.risk_level,
            lastPredicted: new Date(),
          },
        };

        await Student.findByIdAndUpdate(
          student._id,
          { $set: updateData },
          { new: true }
        );

        updated++;
        console.log(
          `✅ Updated student ${index + 1}: ${
            prediction.predicted_class
          } (risk: ${riskLevel})`
        );
      } catch (error) {
        errors.push(`Row ${index}: ${(error as Error).message}`);
      }
    }

    console.log(
      `✅ Updated ${updated} students with neural network predictions`
    );

    return NextResponse.json({
      success: true,
      updated,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error("Error updating predictions:", error);
    return NextResponse.json(
      { error: "Failed to update predictions" },
      { status: 500 }
    );
  }
}
