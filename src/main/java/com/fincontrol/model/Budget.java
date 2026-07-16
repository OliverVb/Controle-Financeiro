package com.fincontrol.model;

import java.math.BigDecimal;
import java.time.LocalDateTime;

/**
 * Modelo de Orçamento
 */
public class Budget {
    private String id;
    private String category;
    private String costCenter;
    private BigDecimal amount;
    private int month;
    private int year;
    private String owner;
    private LocalDateTime createdAt;
    
    // Campos auxiliares
    private String categoryName;
    private String categoryIcon;
    private String categoryColor;
    private String costCenterName;
    private BigDecimal spent; // Valor gasto no período
    
    public Budget() {}
    
    // Getters e Setters
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    
    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }
    
    public String getCostCenter() { return costCenter; }
    public void setCostCenter(String costCenter) { this.costCenter = costCenter; }
    
    public BigDecimal getAmount() { return amount; }
    public void setAmount(BigDecimal amount) { this.amount = amount; }
    
    public int getMonth() { return month; }
    public void setMonth(int month) { this.month = month; }
    
    public int getYear() { return year; }
    public void setYear(int year) { this.year = year; }
    
    public String getOwner() { return owner; }
    public void setOwner(String owner) { this.owner = owner; }
    
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    
    public String getCategoryName() { return categoryName; }
    public void setCategoryName(String categoryName) { this.categoryName = categoryName; }
    
    public String getCategoryIcon() { return categoryIcon; }
    public void setCategoryIcon(String categoryIcon) { this.categoryIcon = categoryIcon; }
    
    public String getCategoryColor() { return categoryColor; }
    public void setCategoryColor(String categoryColor) { this.categoryColor = categoryColor; }
    
    public String getCostCenterName() { return costCenterName; }
    public void setCostCenterName(String costCenterName) { this.costCenterName = costCenterName; }
    
    public BigDecimal getSpent() { return spent; }
    public void setSpent(BigDecimal spent) { this.spent = spent; }
    
    public BigDecimal getRemaining() {
        if (spent == null) return amount;
        return amount.subtract(spent);
    }
    
    public double getPercentUsed() {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) == 0) return 0;
        if (spent == null) return 0;
        return spent.divide(amount, 4, BigDecimal.ROUND_HALF_UP)
                .multiply(new BigDecimal(100)).doubleValue();
    }
    
    public String getMonthName() {
        String[] months = {"", "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
                "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"};
        return months[month];
    }
}
